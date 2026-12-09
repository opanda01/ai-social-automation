import { z } from 'zod';
import { BackdropSchema } from '@ro/pipeline/script';
import { ThemeNameSchema } from '@ro/pipeline/themes';
import { sec } from '../../layout';

/** Kim Yalan Söylüyor şablonu. Bulmaca pipeline'da üretilip çözücüyle (tek çözüm) doğrulanır. */
export const KimYalanProps = z
  .object({
    lang: z.enum(['tr', 'en']).optional(),
    theme: ThemeNameSchema.optional(),
    backdrop: BackdropSchema.optional(),
    puzzle: z.object({
      question: z.string().max(40),
      names: z.array(z.string().max(12)).min(3).max(4),
      statements: z.array(z.string().max(40)).min(3).max(4),
      liar: z.number().int().min(0),
      culprit: z.number().int().min(0),
      reasoning: z.array(z.string().max(60)).min(3).max(4),
      thinkSec: z.number().int().min(4).max(12),
      closing: z.string().max(50),
    }),
    musicVolume: z.number().min(0).max(1).default(0.18),
    /** Sahne kimliği → ses (kanca, ifade1..4, dusun, cozum, kapanis). Bölüm, ses bitene kadar uzar. */
    narration: z.record(z.string(), z.object({ src: z.string(), durationSec: z.number().positive() })).default({}),
  })
  .refine((p) => p.puzzle.names.length === p.puzzle.statements.length && p.puzzle.names.length === p.puzzle.reasoning.length, {
    message: 'names, statements ve reasoning aynı sayıda olmalı',
  })
  .refine((p) => p.puzzle.liar < p.puzzle.names.length && p.puzzle.culprit < p.puzzle.names.length, { message: 'liar/culprit dizin dışında' });
export type KimYalanProps = z.infer<typeof KimYalanProps>;

/** Zaman çizelgesi (kare). Sabitler pipeline'daki tahminle aynı (packages/pipeline/src/formats/kim-yalan.ts). */
export function timeline(p: KimYalanProps) {
  const voice = (id: string, pad: number) => (p.narration[id] ? sec(p.narration[id]!.durationSec + pad) : 0);
  let cursor = 0;
  const seg = (dur: number) => {
    const s = { from: cursor, dur };
    cursor += dur;
    return s;
  };
  const hook = seg(Math.max(sec(2.4), voice('kanca', 0.2)));
  const statements = p.puzzle.names.map((_, i) => seg(Math.max(sec(2.6), voice(`ifade${i + 1}`, 0.3))));
  const thinkIntro = seg(Math.max(sec(1.2), voice('dusun', 0.2)));
  const countdown = seg(sec(p.puzzle.thinkSec));
  const reasonEach = sec(1.1);
  const reveal = seg(Math.max(sec(1.2) + reasonEach * p.puzzle.reasoning.length + sec(1.2), voice('cozum', 0.5)));
  const closing = seg(Math.max(sec(2.5), voice('kapanis', 0.6)));
  return { hook, statements, thinkIntro, countdown, reveal, reasonEach, reasonsFrom: reveal.from + sec(1.2), closing, total: cursor };
}
