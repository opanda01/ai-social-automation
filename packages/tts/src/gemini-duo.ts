import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GEMINI_TTS_DEFAULT_MODEL, geminiSpeechWav } from './gemini.js';
import { CACHE } from './paths.js';
import type { BatchLine, SynthContext, SynthResult, TtsProvider } from './providers.js';
import type { Timed } from './align.js';
import { splitTake } from './split.js';

export interface GeminiDuoOptions {
  /** Default: GOOGLE_API_KEY, then GEMINI_API_KEY. */
  apiKey?: string;
  model?: string;
  /** Direction put before the conversation, e.g. "A tense argument between two people:". Not spoken. */
  style?: string;
  fetchFn?: typeof fetch;
  /** The same conversation is not asked (or billed) twice. Default: <cache>/gemini-duo. */
  cacheDir?: string;
  monthlyLimit?: number;
  usdPerMillionChars?: number;
  publishable?: boolean;
  timeoutMs?: number;
  /** Finds word times in the recording (default: whisper.cpp). For tests and other recognisers. */
  hear?: (wav: string, lang: 'tr' | 'en') => Promise<Timed[]>;
}

const NAME = /^[A-Za-z][A-Za-z0-9 _-]{0,31}$/;
const VOICE = /^[A-Za-z][A-Za-z0-9_-]{1,31}$/;

/**
 * Two characters, one request: Gemini speaks the whole conversation in one go (it sounds like a real exchange, and one call is
 * billed instead of one per line). The recording is then cut into lines at the quietest moment between them.
 * Exactly two speakers are supported by Gemini. `speakers` maps a cast id (the scene's `who` / `from`) to its voice:
 *   new GeminiDuoProvider({ ece: 'Leda', mert: 'Fenrir' })
 * Lines are voiced at normal speed; the video layer speeds a line up afterwards where it must fit.
 * Output carries an invisible SynthID watermark. Model names change: set `model`.
 */
export class GeminiDuoProvider implements TtsProvider {
  readonly id = 'gemini-duo';
  readonly voiceId: string;
  readonly license = "Gemini speech generation: use under Google's terms; output carries an invisible SynthID watermark";
  readonly publishable: boolean;
  readonly monthlyUnitLimit: number;
  private readonly key: string;
  private readonly model: string;
  private readonly style: string;
  private readonly fetchFn: typeof fetch;
  private readonly cacheDir: string;
  private readonly price: number;
  private readonly timeout: number;
  private readonly hear: GeminiDuoOptions['hear'];
  private readonly cast: [string, string][]; // [cast id, voice]

  constructor(speakers: Record<string, string>, o: GeminiDuoOptions = {}) {
    const key = o.apiKey ?? process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
    if (!key) throw new Error('No Google key. Set GOOGLE_API_KEY or GEMINI_API_KEY (or pass apiKey) for Gemini speech.');
    this.key = key;
    this.cast = Object.entries(speakers);
    if (this.cast.length !== 2) throw new Error(`GeminiDuoProvider needs exactly two speakers (Gemini's limit); got ${this.cast.length}.`);
    for (const [who, voice] of this.cast) {
      if (!NAME.test(who)) throw new Error(`Speaker id "${who}" must be letters, digits, space, - or _ (it is spoken-script text).`);
      if (!VOICE.test(voice)) throw new Error(`Gemini voice "${voice}" is not a voice name, e.g. Leda.`);
    }
    if (this.cast[0]![0].toLowerCase() === this.cast[1]![0].toLowerCase()) throw new Error('The two speakers need different ids.');
    this.voiceId = this.cast.map(([, v]) => v).join('+');
    this.model = o.model ?? GEMINI_TTS_DEFAULT_MODEL;
    this.style = o.style ?? '';
    this.fetchFn = o.fetchFn ?? fetch;
    this.cacheDir = o.cacheDir ?? join(CACHE, 'gemini-duo');
    this.monthlyUnitLimit = o.monthlyLimit ?? 200_000;
    this.price = o.usdPerMillionChars ?? 0;
    this.publishable = o.publishable ?? true;
    this.timeout = o.timeoutMs ?? 120_000;
    this.hear = o.hear;
  }

  estimateUsd(chars: number): number {
    return (chars * this.price) / 1_000_000;
  }

  /** A single line cannot be a conversation: use synthesizeBatch (createVideo does). */
  async synthesize(): Promise<void> {
    throw new Error('GeminiDuoProvider voices a whole conversation at once; it has no single-line mode. Use it through createVideo, or call synthesizeBatch.');
  }

  /** The speaker's name as it appears in the transcript: the cast id, capitalised as given. */
  private who(ctx: SynthContext): string {
    const hit = this.cast.find(([w]) => w.toLowerCase() === (ctx.speaker ?? '').toLowerCase());
    if (!hit) throw new Error(`Line spoken by "${ctx.speaker ?? '(nobody)'}": GeminiDuoProvider knows ${this.cast.map(([w]) => `"${w}"`).join(' and ')}. Name the speaker in the scene (who / from).`);
    return hit[0];
  }

  async synthesizeBatch(lines: BatchLine[], work?: { dir?: string }): Promise<SynthResult> {
    if (!lines.length) return {};
    const names = lines.map((l) => this.who(l.ctx));
    const texts = lines.map((l) => l.text.replace(/\s+/g, ' ').trim());
    const transcript = (this.style ? `${this.style}\n` : '') + texts.map((t, i) => `${names[i]}: ${t}`).join('\n');
    const lang = lines[0]!.ctx.lang ?? 'tr';
    const cached = join(this.cacheDir, `${createHash('sha256').update(JSON.stringify([this.model, this.cast, transcript])).digest('hex').slice(0, 32)}.wav`);
    const hit = existsSync(cached);
    const scratch = work?.dir ?? mkdtempSync(join(tmpdir(), 'sib-duo-'));
    const take = join(scratch, 'take.wav');
    try {
      if (hit) copyFileSync(cached, take);
      else {
        const wav = await geminiSpeechWav({
          fetchFn: this.fetchFn,
          key: this.key,
          model: this.model,
          text: transcript,
          speechConfig: { multiSpeakerVoiceConfig: { speakerVoiceConfigs: this.cast.map(([who, voice]) => ({ speaker: who, voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } })) } },
          timeoutMs: this.timeout,
        });
        writeFileSync(take, wav);
        mkdirSync(this.cacheDir, { recursive: true });
        writeFileSync(cached, wav);
      }
      await splitTake(take, texts, lines.map((l) => l.out), { lang, workDir: scratch, ...(this.hear ? { hear: this.hear } : {}) });
    } finally {
      if (!work?.dir) rmSync(scratch, { recursive: true, force: true });
    }
    return hit ? { cached: true } : {};
  }
}
