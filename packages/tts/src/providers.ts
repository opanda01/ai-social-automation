import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './audio.js';
import { ChatterboxProvider, chatterboxDir } from './chatterbox.js';
import { GeminiTtsProvider } from './gemini.js';
import { GoogleProvider } from './google.js';
import { HttpProvider } from './http.js';
import { OwnVoiceProvider } from './own-voice.js';
import { PIPER_EXE, VOICES_DIR } from './paths.js';

/** What a voice provider may want to know about the line it is voicing. */
export interface SynthContext {
  /** Who speaks (cast id, from scene props `who` / `from`). Lets a router pick a voice per character. */
  speaker?: string;
  /** Language of the script. */
  lang?: 'tr' | 'en';
}

/** Returned by synthesize when it did not call a paid service (so it is not counted against limits). */
export interface SynthResult {
  cached?: boolean;
}

/** One line of a conversation voiced in a single request. */
export interface BatchLine {
  text: string;
  ctx: SynthContext;
  /** Where to write this line's WAV. */
  out: string;
}

/** Ses sağlayıcısı. Niş yaml'ındaki voice.tts alanı hangisinin kullanılacağını seçer. */
export interface TtsProvider {
  id: string;
  voiceId: string;
  license: string;
  /** Lisans ticari yayına izin vermiyorsa false: bu sesle üretilen video yayınlanamaz. */
  publishable: boolean;
  /** text → WAV dosyası. speed: 1 normal, 1.1 = %10 hızlı. */
  synthesize(text: string, outWav: string, speed?: number, ctx?: SynthContext): Promise<void | SynthResult>;
  /** Optional: estimated cost in USD of voicing this many characters. Free and local providers leave it out (= 0). */
  estimateUsd?(chars: number): number;
  /** Optional: monthly characters that keep a free quota safe. Applied when the studio sets no limit for this provider. */
  monthlyUnitLimit?: number;
  /** Optional: how many paid calls one synthesize makes (default 1; best-of-3 makes 3). */
  calls?: number;
  /** Optional: the provider that really voices this line (a router answers with one of its voices). */
  route?(ctx: SynthContext): TtsProvider;
  /**
   * Optional: voice all lines of a video in one request and write one WAV per line (a conversation between two characters).
   * Lines come at normal speed; the caller speeds a line up afterwards where it must fit. When absent, lines are voiced one by one.
   */
  synthesizeBatch?(lines: BatchLine[], work?: { dir?: string }): Promise<void | SynthResult>;
  /** Optional: called with every line before voicing starts, to fail early. */
  prepare?(texts: readonly string[], contexts?: readonly SynthContext[]): Promise<void>;
}

/**
 * Piper (açık kaynak, yerel, ücretsiz). Türkçe tek ses: dfki.
 * DİKKAT: dfki ses verisinin lisansı CC BY-NC-SA 4.0 (ticari kullanım yok) → yalnızca geliştirme/deneme.
 */
export class PiperProvider implements TtsProvider {
  readonly id = 'piper';
  readonly license = 'CC BY-NC-SA 4.0 (ticari olmayan)';
  readonly publishable = false;
  constructor(
    readonly voiceId = 'tr_TR-dfki-medium',
    /** Piper varsayılanı yavaş (≈2 kelime/sn); 1.3 ≈ 2,7-2,9 kelime/sn. */
    private readonly baseSpeed = 1.3,
  ) {}

  async synthesize(text: string, outWav: string, speed = 1): Promise<void> {
    const model = join(VOICES_DIR, `${this.voiceId}.onnx`);
    if (!existsSync(PIPER_EXE) || !existsSync(model)) throw new Error('Piper or the voice model is missing. See the voice setup in README.tr.md.');
    const lengthScale = (1 / (this.baseSpeed * speed)).toFixed(3);
    await run(PIPER_EXE, ['--model', model, '--length_scale', lengthScale, '--sentence_silence', '0.15', '--output_file', outWav], text);
  }
}

export type ProviderFactory = (voiceId: string | null) => TtsProvider;

/** One Chatterbox server per voice name, so the model stays loaded between videos. */
const chatterboxVoices = new Map<string, ChatterboxProvider>();
function sharedChatterbox(voiceId: string | null): ChatterboxProvider {
  const name = voiceId ?? 'reference';
  if (!/^[A-Za-z0-9_-]+$/.test(name)) throw new Error(`Invalid voice id "${name}" (letters, digits, - and _ only)`);
  let p = chatterboxVoices.get(name);
  if (!p) {
    // Voice "bob" clones <cache>/chatterbox/bob.wav; no name uses CHATTERBOX_REFERENCE or reference.wav
    p = new ChatterboxProvider({ voiceId: name, publishable: process.env.CHATTERBOX_PUBLISHABLE === 'true', ...(voiceId ? { reference: join(chatterboxDir(), `${voiceId}.wav`) } : {}) });
    chatterboxVoices.set(name, p);
  }
  return p;
}

const PROVIDERS = new Map<string, ProviderFactory>([
  ['piper', (v) => new PiperProvider(v ?? undefined)],
  ['own-voice', (v) => new OwnVoiceProvider(v ?? undefined)],
  ['http', (v) => new HttpProvider(v ?? undefined)],
  ['google', (v) => new GoogleProvider(v)],
  ['gemini', (v) => new GeminiTtsProvider(v)],
  ['chatterbox', sharedChatterbox],
]);

/** Adds (or replaces) a voice provider. */
export function registerProvider(name: string, factory: ProviderFactory): void {
  PROVIDERS.set(name, factory);
}

export function providerFor(tts: string, voiceId: string | null): TtsProvider {
  const factory = PROVIDERS.get(tts);
  if (!factory) throw new Error(`Unknown TTS provider: ${tts} (available: ${[...PROVIDERS.keys()].join(', ')})`);
  return factory(voiceId);
}
