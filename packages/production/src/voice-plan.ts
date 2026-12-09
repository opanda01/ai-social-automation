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
  // elevenlabs is a placeholder (not implemented); every other provider, google included, is used as named.
  if (!voice.from && !['elevenlabs'].includes(voice.tts)) return { provider: providerFor(voice.tts, voice.voiceId) };
  if (!voice.from) return { provider: providerFor('piper', null) }; // eski davranış: deneme sesi (yayınlanamaz)
  try {
    return { provider: providerFor(voice.tts, voice.voiceId) };
  } catch (e) {
    return { provider: null, warning: `Voice-over was due to start on ${voice.from} but is not ready; the video was produced silent. ${(e as Error).message.split('. Use')[0]}` };
  }
}
