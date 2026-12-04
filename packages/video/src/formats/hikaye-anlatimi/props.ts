import { z } from 'zod';
import type { Script } from '@ro/pipeline/script';
import { HikayeScript } from '@ro/pipeline/formats/hikaye-anlatimi';
import { FPS, sec } from '../../layout';

// Şema ve format kuralları pipeline'da: üretici (Claude) ve render aynı kuralı kullanır.
export {
  ARTS,
  STORY_COMPONENTS,
  type Art,
  type Sahne,
  type SahneOge,
  type SahnePlan,
  type CoverProps,
  type LessonProps,
  type QuestionProps,
  type SceneProps,
} from '@ro/pipeline/formats/hikaye-anlatimi';

/** psy-story = ScriptSchema + Hikâye Anlatımı kuralları (§10.1). */
export const PsyStoryProps = HikayeScript;
export type PsyStoryProps = Script;

/** Kelime zamanlaması (adım 3'te TTS'ten gelecek). Yoksa seslendirme metninden tahmin edilir. */
export const WordTimingSchema = z.object({ word: z.string(), startSec: z.number().min(0), endSec: z.number().min(0) });
export type WordTiming = z.infer<typeof WordTimingSchema>;

/** Zaman çizelgesi (kare). */
export function timeline(p: Script) {
  const scenes = p.scenes.map((sc) => ({ from: sec(sc.startSec), dur: sec(sc.durationSec) }));
  const last = scenes.at(-1);
  return { scenes, total: last ? last.from + last.dur : FPS };
}

/**
 * TTS gelene kadar: kelimeleri sahne süresine uzunluklarına göre yayar.
 * Baştan 0,15 sn, sondan 0,35 sn boşluk; noktalama sonrası küçük durak.
 */
export function estimateWords(text: string, startSec: number, durationSec: number): WordTiming[] {
  const words = text.split(/\s+/).filter(Boolean);
  const weight = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '').length + 2 + (/[.,:;?!]["”]?$/.test(w) ? 3 : 0);
  const sum = words.reduce((t, w) => t + weight(w), 0);
  const usable = Math.max(0.5, durationSec - 0.5);
  let t = startSec + 0.15;
  return words.map((w) => {
    const d = (weight(w) / sum) * usable;
    const out = { word: w, startSec: t, endSec: t + d };
    t += d;
    return out;
  });
}
