import { z } from 'zod';
import { ThemeNameSchema } from './themes.js';

/**
 * Senaryo şeması (plan, adım 3): 20-40 sn, ilk 2 sn kanca, tek fikir, net kapanış.
 * LLM çıktısı bu şemayla doğrulanır; render şablonları da bu yapıyı okur.
 */
/** Seslendirmedeki bir kelimenin zamanı (sn, videonun başından). Altyazı bunu kullanır. */
export const WordTimingSchema = z.object({ word: z.string(), startSec: z.number().min(0), endSec: z.number().min(0) });
export type WordTiming = z.infer<typeof WordTimingSchema>;

/** Seslendirme bilgisi (adım 3). Lisansı yayına uygun olmayan ses = publishable false → yayın engellenir. */
export const VoiceInfoSchema = z.object({
  provider: z.string(),
  voiceId: z.string(),
  license: z.string(),
  publishable: z.boolean(),
  /** Fon müziği düzeyi (0-1): konuşmanın ~20 dB altı olacak şekilde hesaplanır. */
  musicVolume: z.number().min(0).max(1),
});
export type VoiceInfo = z.infer<typeof VoiceInfoSchema>;

/**
 * A picture behind the whole video (a photo or an illustration), dimmed so the text stays readable.
 * `src` is a file inside the template bundle's public folder; the library puts the picture there.
 */
export const BackdropSchema = z.object({
  src: z
    .string()
    .regex(/^[\w][\w./-]*$/, 'a relative path inside public/')
    .refine((s) => !s.split('/').includes('..'), 'no ".." in the path'),
  /** How much of the page colour covers the picture (0 = none, 0.9 = almost hidden). Default 0.6. */
  dim: z.number().min(0).max(0.9).default(0.6),
  /** Credit line, when the licence asks for one. */
  credit: z.string().optional(),
  /** Made by an AI model (for the platform's AI label). */
  aiGenerated: z.boolean().optional(),
});
export type Backdrop = z.infer<typeof BackdropSchema>;

export const SceneSchema = z.object({
  id: z.string(),
  /** Remotion şablonundaki sahne bileşeni (ör. "hook-question", "chart-bar", "chat-bubble"). */
  component: z.string(),
  startSec: z.number().min(0),
  durationSec: z.number().positive(),
  /** Seslendirme metni. */
  voiceover: z.string(),
  /** The scene never gets shorter than this when voiced (a countdown must keep its length). Default: none. */
  minDurationSec: z.number().positive().optional(),
  /** Ekranda yazan kısa metin (altyazıdan ayrı, en çok ~7 kelime). */
  onScreenText: z.string().max(60).optional(),
  /** Sahneye özel veri (grafik değerleri, diyalog satırları vb.). */
  props: z.record(z.string(), z.unknown()).default({}),
  /** Bu sahnede AI üretimi gerçekçi görüntü var mı? */
  aiGenerated: z.boolean().default(false),
  /** Sahnenin seslendirme dosyası (video paketinin public klasörüne göre yol). */
  audio: z.object({ src: z.string(), durationSec: z.number().positive() }).optional(),
  /** Bu sahnedeki kelimelerin gerçek zamanları (videonun başından itibaren). */
  words: z.array(WordTimingSchema).optional(),
});

export const ClaimSchema = z.object({
  text: z.string(),
  /** Kaynaksız iddia onaya düşmez (plan, adım 2). */
  sourceUrl: z.url(),
  sourceTitle: z.string(),
});

export const ScriptSchema = z
  .object({
    formatId: z.string(),
    /** Language of on-screen template labels (default: tr). */
    lang: z.enum(['tr', 'en']).optional(),
    /** Color theme of the puzzle templates (default: classic). */
    theme: ThemeNameSchema.optional(),
    /** A picture behind the video; optional. */
    backdrop: BackdropSchema.optional(),
    title: z.string(),
    hookType: z.enum(['question', 'myth-bust', 'pov', 'stat', 'challenge', 'cliffhanger', 'contrast']),
    hookText: z.string().describe('İlk 2 saniyede söylenen/yazan cümle'),
    singleIdea: z.string().describe('Videonun tek cümlelik fikri'),
    scenes: z.array(SceneSchema).min(3).max(10),
    closing: z.string().describe('Net kapanış: sonuç, soru veya devam vaadi'),
    claims: z.array(ClaimSchema),
    caption: z.string().max(2200),
    hashtags: z.array(z.string()).max(5),
    /** Seslendirildiyse dolu; yoksa video sessiz (yalnızca müzik) render edilir. */
    voice: VoiceInfoSchema.optional(),
  })
  .superRefine((s, ctx) => {
    const total = s.scenes.reduce((t, sc) => t + sc.durationSec, 0);
    if (total < 20 || total > 40) ctx.addIssue({ code: 'custom', message: `Total length must be 20-40 s, got ${total.toFixed(1)} s` });
    const first = s.scenes[0];
    if (first && first.durationSec > 2.5) ctx.addIssue({ code: 'custom', message: 'The hook scene is longer than 2.5 s' });
  });

export type Script = z.infer<typeof ScriptSchema>;
