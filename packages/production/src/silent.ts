import type { Script } from '@ro/pipeline/script';

/** Sessiz videoda fon müziği düzeyi (konuşma yok; ses seviyesi render sonrası −14 LUFS'e getirilir). */
const SILENT_MUSIC = 0.35;

/**
 * `voice.tts: none` nişleri: seslendirme yapılmaz, video yalnızca kendi müziğimiz ve efektlerimizle çıkar.
 * Ses lisansı engeli yoktur; açıklamadaki "yapay zekâ seslendirmesi" satırı çıkarılır.
 */
export function silentScript(script: Script): Script {
  return {
    ...script,
    caption: script.caption
      .split('\n')
      .filter((l) => !l.startsWith('Seslendirme yapay'))
      .join('\n')
      .trim(),
    voice: { provider: 'none', voiceId: '-', license: 'Seslendirme yok; kendi müzik ve efektlerimiz', publishable: true, musicVolume: SILENT_MUSIC },
  };
}
