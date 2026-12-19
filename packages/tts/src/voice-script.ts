import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { Script } from '@ro/pipeline/script';
import { alignWords, whisperWords } from './align.js';
import { changeTempo, measureLufs, prepareVoice, toWhisperWav, wavDuration } from './audio.js';
import { toSpoken, type Pronunciations } from './normalize.js';
import { VIDEO_PUBLIC } from './paths.js';
import type { SynthContext, TtsProvider } from './providers.js';

/** Konuşma hedefi ve müzik farkı (§2.4: müzik konuşmanın 18-22 dB altında). */
/** Sahne aralarındaki sessizlik ortalamayı ~2,5 dB düşürür; −14 konuşma → video ≈ −14…−15 LUFS (§2.1). */
const VOICE_LUFS = -14;
const MUSIC_BELOW_DB = 20;
/** Sahne sonu nefesi (sn). Kancada kısa tutulur. */
const GAP = 0.3;
const HOOK_GAP = 0.1;
/** ScriptSchema: kanca sahnesi ≤ 2,5 sn. */
const HOOK_MAX = 2.5;
/** Tempo en fazla bu kadar artırılır; daha uzunsa metin kısaltılmalı (format kontrolü yakalar). */
const MAX_TEMPO = 1.25;

/** Length of a voiced scene: the voice plus a breath (at most 2.5 s for the hook), never less than the scene's own minimum. */
export function sceneDuration(audioSec: number, isHook: boolean, minSec = 0): number {
  return round(Math.max(minSec, Math.min(audioSec + (isHook ? HOOK_GAP : GAP), isHook ? HOOK_MAX : Infinity)));
}

/** Who speaks a scene: chat and quiz formats name the character in props. */
export function speakerOf(sc: { props: Record<string, unknown> }): { speaker?: string } {
  const who = sc.props.who ?? sc.props.from;
  return typeof who === 'string' && who ? { speaker: who } : {};
}

export interface VoiceOptions {
  script: Script;
  niche: string;
  slug: string;
  provider: TtsProvider;
  /** Fon müziği dosyası (public/ altına göre). */
  musicFile: string;
  /** Format süresi üst sınırı (sn). Aşılırsa tempo artırılır. */
  maxSec?: number;
  /** Words the voice should say differently from how they are written. */
  pronunciations?: Pronunciations;
  log?: (msg: string) => void;
}

export interface SceneReport {
  id: string;
  audioSec: number;
  speed: number;
  heardWords: number;
  matchedWords: number;
  totalWords: number;
}

/**
 * Senaryoyu seslendirir. Her sahne ayrı WAV (public/tts/<niş>/<senaryo>/<sahne>.wav).
 * Sahne süreleri tahminden gerçek ses süresine güncellenir; kelime zamanları whisper ile bulunur.
 * Aynı senaryo yeniden çalıştırılırsa eski sesler silinip yeniden üretilir (iki kopya oluşmaz).
 */
export async function voiceScript(o: VoiceOptions): Promise<{ script: Script; scenes: SceneReport[]; issues: string[] }> {
  const log = o.log ?? (() => {});
  const rel = `tts/${o.niche}/${o.slug}`;
  const outDir = join(VIDEO_PUBLIC, ...rel.split('/'));
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const tmp = join(tmpdir(), `ro-tts-${process.pid}`);
  mkdirSync(tmp, { recursive: true });

  const lang = o.script.lang ?? 'tr';
  let issues: string[] = [];
  let reports: SceneReport[] = [];
  let scenes: Script['scenes'] = [];
  let cursor = 0;
  /** Genel tempo: süre üst sınırı aşılırsa tüm sahneler aynı oranda hızlanır (ton korunur). */
  let tempo = 1;
  const max = o.maxSec ?? 40;

  const ctxOf = (sc: Script['scenes'][number]): SynthContext => ({ lang, ...speakerOf(sc) });
  await o.provider.prepare?.(o.script.scenes.map((sc) => toSpoken(sc.voiceover, lang, o.pronunciations)), o.script.scenes.map(ctxOf));

  try {
    for (let pass = 1; pass <= 2; pass++) {
      issues = [];
      reports = [];
      scenes = [];
      cursor = 0;
      await voiceAll();
      if (cursor <= max - 0.5 || pass === 2) break;
      tempo = Math.min(MAX_TEMPO, (cursor / (max - 1)) * tempo);
      log(` → ${cursor.toFixed(1)} s exceeds the ${max} s limit; re-voicing all scenes at ×${tempo.toFixed(2)}`);
    }

    // Müzik düzeyi: konuşmanın ~20 dB altı
    const musicLufs = await measureLufs(join(VIDEO_PUBLIC, ...o.musicFile.split('/')));
    const musicVolume = round(Math.min(1, 10 ** ((VOICE_LUFS - MUSIC_BELOW_DB - musicLufs) / 20)), 3);

    return {
      script: {
        ...o.script,
        scenes,
        voice: { provider: o.provider.id, voiceId: o.provider.voiceId, license: o.provider.license, publishable: o.provider.publishable, musicVolume },
      },
      scenes: reports,
      issues,
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  /** One request for the whole conversation (providers with synthesizeBatch); lines are then sped up here. */
  let takes: Map<string, string> | undefined;
  async function say(sc: Script['scenes'][number], spoken: string, raw: string, speed: number) {
    if (o.provider.synthesizeBatch) {
      if (!takes) {
        const batch = o.script.scenes.map((s) => ({ text: toSpoken(s.voiceover, lang, o.pronunciations), ctx: ctxOf(s), out: join(tmp, `${s.id}.take.wav`) }));
        await o.provider.synthesizeBatch(batch, { dir: tmp });
        takes = new Map(o.script.scenes.map((s, i) => [s.id, batch[i]!.out]));
      }
      const take = takes.get(sc.id)!;
      if (Math.abs(speed - 1) < 0.005) copyFileSync(take, raw);
      else await changeTempo(take, raw, speed);
      return;
    }
    await o.provider.synthesize(spoken, raw, speed, ctxOf(sc));
  }

  async function voiceAll() {
    for (const [i, sc] of o.script.scenes.entries()) {
      const isHook = i === 0;
      const spoken = toSpoken(sc.voiceover, lang, o.pronunciations);
      const raw = join(tmp, `${sc.id}.raw.wav`);
      const file = join(outDir, `${sc.id}.wav`);

      let speed = tempo;
      await say(sc, spoken, raw, speed);
      await prepareVoice(raw, file, VOICE_LUFS);
      let dur = wavDuration(file);

      // Kanca 2,5 sn'ye sığmazsa hızlandırılır (en çok ×1,35, 2 deneme; Piper her üretimde biraz farklı süre verir).
      // Hedef sınırın 0,1 sn altı: kıl payı sığan kanca bir sonraki üretimde taşabilir.
      const hookTarget = HOOK_MAX - HOOK_GAP - 0.1;
      for (let k = 0; isHook && dur > hookTarget && k < 2 && speed < 1.35; k++) {
        speed = Math.min(1.35, speed * (dur / hookTarget));
        await say(sc, spoken, raw, speed);
        await prepareVoice(raw, file, VOICE_LUFS);
        dur = wavDuration(file);
      }
      if (isHook && dur + HOOK_GAP > HOOK_MAX) issues.push(`Hook audio is ${dur.toFixed(2)} s and does not fit 2.5 s; shorten the hook text`);

      const wav16 = join(tmp, `${sc.id}.16k.wav`);
      await toWhisperWav(file, wav16);
      const heard = await whisperWords(wav16, lang);
      const display = sc.voiceover.split(/\s+/).filter(Boolean);
      const aligned = alignWords(display, heard, dur);
      const matched = aligned.filter((w) => w.matched).length;
      const startSec = round(cursor);
      const durationSec = sceneDuration(dur, isHook, sc.minDurationSec);

      scenes.push({
        ...sc,
        startSec,
        durationSec,
        audio: { src: `${rel}/${sc.id}.wav`, durationSec: round(dur) },
        words: aligned.map((w) => ({ word: w.word, startSec: round(startSec + w.start, 3), endSec: round(startSec + w.end, 3) })),
      });
      reports.push({ id: sc.id, audioSec: round(dur), speed: round(speed), heardWords: heard.length, matchedWords: matched, totalWords: display.length });
      log(`  ${sc.id.padEnd(10)} ${dur.toFixed(2)} s${speed !== 1 ? ` (speed ×${speed.toFixed(2)})` : ''} · ${matched}/${display.length} words matched`);
      cursor += durationSec;
    }
  }
}

const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
