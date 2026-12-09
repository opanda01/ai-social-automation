import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { alignWords, whisperWords } from './align.js';
import { toWhisperWav, wavDuration } from './audio.js';
import type { SynthContext, SynthResult, TtsProvider } from './providers.js';

/** Scores one candidate: higher is better. */
export type Judge = (text: string, wavFile: string, ctx: SynthContext) => Promise<number>;

/**
 * The default judge: how many of the words did a speech recognizer (whisper) understand?
 * A garbled or half-spoken take scores low. Needs the whisper install (installWhisper).
 */
export const whisperJudge: Judge = async (text, wav, ctx) => {
  const tmp = mkdtempSync(join(tmpdir(), 'sib-judge-'));
  try {
    const wav16 = join(tmp, 'a.16k.wav');
    await toWhisperWav(wav, wav16);
    const heard = await whisperWords(wav16, ctx.lang ?? 'tr');
    return alignWords(text.split(/\s+/).filter(Boolean), heard, wavDuration(wav)).filter((w) => w.matched).length;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
};

export interface BestOfOptions {
  /** How many takes per line. Default 3. Each one is a paid call for a paid provider. */
  n?: number;
  judge?: Judge;
}

/**
 * Voices every line n times and keeps the take that scores best. Ties go to the take whose length is
 * closest to the median (too short = cut off, too long = stuck). Useful for voices that sometimes stumble, such as cloned ones.
 * Works with any provider; `calls` makes the budget count all n takes.
 */
export function bestOfN(inner: TtsProvider, o: BestOfOptions = {}): TtsProvider {
  const n = o.n ?? 3;
  if (!Number.isInteger(n) || n < 1) throw new Error('bestOfN: n must be a whole number, 1 or more');
  const judge = o.judge ?? whisperJudge;
  return {
    ...inner,
    calls: (inner.calls ?? 1) * n,
    // `...inner` copies a class instance's own fields only; keep the methods that matter
    estimateUsd: inner.estimateUsd?.bind(inner),
    prepare: inner.prepare?.bind(inner),
    route: undefined,
    async synthesize(text, outWav, speed, ctx = {}): Promise<void | SynthResult> {
      if (n === 1) return inner.synthesize(text, outWav, speed, ctx);
      const tmp = mkdtempSync(join(tmpdir(), 'sib-bestof-'));
      try {
        const takes: { file: string; score: number; sec: number }[] = [];
        let cached = true;
        for (let i = 0; i < n; i++) {
          const file = join(tmp, `${i}.wav`);
          const r = await inner.synthesize(text, file, speed, ctx);
          cached &&= !!r?.cached;
          takes.push({ file, score: await judge(text, file, ctx), sec: wavDuration(file) });
        }
        const median = [...takes].map((t) => t.sec).sort((a, b) => a - b)[Math.floor(takes.length / 2)]!;
        const best = [...takes].sort((a, b) => b.score - a.score || Math.abs(a.sec - median) - Math.abs(b.sec - median))[0]!;
        copyFileSync(best.file, outWav);
        return cached ? { cached: true } : {};
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    },
  };
}
