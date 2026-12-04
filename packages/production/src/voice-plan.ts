import type { Niche } from '@ro/core';
import { providerFor, type TtsProvider } from '@ro/tts';

/**
 * O günün videosu sesli mi? provider null = sessiz.
 * `voice.from` verilmiş nişte: o güne kadar sessiz; sonrasında niş sağlayıcısı. Sağlayıcı henüz yoksa yine sessiz
 * çıkar ve uyarı döner (yayınlanamayan deneme sesine düşülmez).
 */
export function voicePlan(voice: Niche['voice'], day: string, override?: string): { provider: TtsProvider | null; warning?: string } {
  if (override) return { provider: providerFor(override, null) };
  if (voice.tts === 'none' || (voice.from && day < voice.from)) return { provider: null };
  if (!voice.from) return { provider: providerFor('piper', null) }; // eski davranış: deneme sesi (yayınlanamaz)
  try {
    return { provider: providerFor(voice.tts, voice.voiceId) };
  } catch (e) {
    return { provider: null, warning: `Seslendirme ${voice.from} tarihinde başlayacaktı ama hazır değil; video sessiz üretildi. ${(e as Error).message.split('. Şimdilik')[0]}` };
  }
}
