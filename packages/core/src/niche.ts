import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';

const Slot = z.string().regex(/^\d{2}:\d{2}$/, 'must be HH:MM');
const Score = z.number().int().min(1).max(5);

export const NicheSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  status: z.enum(['candidate', 'pilot', 'growing', 'paused', 'closed']),
  language: z.enum(['tr', 'en']),
  timezone: z.string(),
  account: z.object({
    handle: z.string().nullable(),
    type: z.enum(['BUSINESS', 'CREATOR']),
  }),
  /** Bu nişte her videoya kattığımız özgün şey (özgünlük kuralı). */
  originality: z.string(),
  voice: z.object({
    /** 'none' or the name of a registered voice provider (docs/own-tts.md). Unknown names fail when voicing starts. */
    tts: z.string().min(1),
    voiceId: z.string().nullable(),
    /** Seslendirmenin başlayacağı gün (YYYY-AA-GG, tırnak içinde). Bu günden önce videolar sessiz çıkar. */
    from: z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/).optional(),
  }),
  /** Gerçekçi AI görüntü veya ses kullanılıyorsa true → AI etiketi zorunlu. */
  aiLabelDefault: z.boolean(),
  tone: z.string(),
  brand: z.object({
    colors: z.array(z.string()).min(1),
    font: z.string(),
    /** Puzzle video color theme; see packages/pipeline/src/themes.ts. */
    theme: z.string().optional(),
    rules: z.array(z.string()),
  }),
  /** Kesin yasaklar (ör. tıbbi tavsiye). Senaryo kontrolü bunlara bakar. */
  redLines: z.array(z.string()),
  formats: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        template: z.string(),
        durationSec: z.tuple([z.number(), z.number()]),
        hook: z.string(),
        beats: z.array(z.string()).min(2),
      }),
    )
    .min(3)
    .max(5),
  schedule: z.object({
    postsPerDay: z.number().int().min(1).max(3),
    slots: z.array(Slot).min(1),
    rotateSlots: z.boolean(),
  }),
  budget: z.object({ monthlyUsd: z.number().positive() }),
  scoring: z.object({
    originality: Score,
    demand: Score,
    producibility: Score,
    lowRisk: Score,
    copyright: Score,
  }),
  sources: z.array(z.string()),
});

export type Niche = z.infer<typeof NicheSchema>;

export function nicheScore(n: Niche): number {
  const s = n.scoring;
  return s.originality + s.demand + s.producibility + s.lowRisk + s.copyright;
}

export function loadNiches(dir: string): Niche[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yaml') && !f.startsWith('_'))
    .map((f) => {
      const res = NicheSchema.safeParse(parse(readFileSync(join(dir, f), 'utf8')));
      if (!res.success) throw new Error(`${f} is invalid:\n${z.prettifyError(res.error)}`);
      // VOICE_PROVIDER in .env (set by npm run setup) wins over the niche file
      const tts = process.env.VOICE_PROVIDER;
      return tts ? { ...res.data, voice: { ...res.data.voice, tts } } : res.data;
    });
}
