import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './audio.js';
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

const notYet = (name: string): ProviderFactory => () => {
  throw new Error(`Provider "${name}" is not implemented yet. Use --saglayici piper for testing.`);
};

const PROVIDERS = new Map<string, ProviderFactory>([
  ['piper', (v) => new PiperProvider(v ?? undefined)],
  ['own-voice', (v) => new OwnVoiceProvider(v ?? undefined)],
  ['http', (v) => new HttpProvider(v ?? undefined)],
  ['google', notYet('google')],
  ['elevenlabs', notYet('elevenlabs')],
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
