import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './audio.js';
import { PIPER_EXE, VOICES_DIR } from './paths.js';

/** Ses sağlayıcısı. Niş yaml'ındaki voice.tts alanı hangisinin kullanılacağını seçer. */
export interface TtsProvider {
  id: string;
  voiceId: string;
  license: string;
  /** Lisans ticari yayına izin vermiyorsa false: bu sesle üretilen video yayınlanamaz. */
  publishable: boolean;
  /** text → WAV dosyası. speed: 1 normal, 1.1 = %10 hızlı. */
  synthesize(text: string, outWav: string, speed?: number): Promise<void>;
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
    if (!existsSync(PIPER_EXE) || !existsSync(model)) throw new Error('Piper ya da ses modeli yok. README → "Seslendirme" kurulumuna bak.');
    const lengthScale = (1 / (this.baseSpeed * speed)).toFixed(3);
    await run(PIPER_EXE, ['--model', model, '--length_scale', lengthScale, '--sentence_silence', '0.15', '--output_file', outWav], text);
  }
}

export function providerFor(tts: string, voiceId: string | null): TtsProvider {
  switch (tts) {
    case 'piper':
      return new PiperProvider(voiceId ?? undefined);
    case 'google':
    case 'elevenlabs':
      throw new Error(`"${tts}" sağlayıcısı henüz eklenmedi (ücretli; kurulum ve maliyet onayı gerekiyor). Şimdilik --saglayici piper kullan.`);
    default:
      throw new Error(`Bilinmeyen TTS sağlayıcısı: ${tts}`);
  }
}
