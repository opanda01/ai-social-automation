import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { ClipResult, VideoClipProvider } from '@ro/images';
import type { Budget } from './budget.js';

/** What to animate. */
export interface ClipSpec {
  /** The still picture to bring to life (PNG, JPEG or WebP). */
  image: string;
  /** What moves, in words: "She waves; a tram passes. Static camera." */
  prompt: string;
  /** Where to save the .mp4. */
  out: string;
  /** Length in seconds; the provider's default when left out. */
  seconds?: number;
}

export interface ClipDeps {
  /** Where made clips are kept so the same request is never paid for twice. */
  cacheDir: string;
  budget: Budget;
  provider?: VideoClipProvider;
}

/** Makes a clip from a picture, spending only what the budget allows. The same picture, prompt and length is answered from the cache. */
export async function makeClip(spec: ClipSpec, deps: ClipDeps): Promise<ClipResult> {
  const { provider } = deps;
  if (!provider) throw new Error('A clip needs a clip maker: createStudio({ clips: new FalClips() }).');
  if (!spec.out.endsWith('.mp4')) throw new Error('clip "out" must end in .mp4');
  if (!spec.prompt.trim()) throw new Error('clip "prompt" is empty: say what should move.');
  if (!existsSync(spec.image)) throw new Error(`clip image not found: ${spec.image}`);
  if (spec.seconds !== undefined && !(spec.seconds > 0 && spec.seconds <= 30)) throw new Error('clip "seconds" must be more than 0 and at most 30.');
  const out = resolve(spec.out);

  const key = createHash('sha256').update(JSON.stringify([provider.id, provider.cacheKey, createHash('sha256').update(readFileSync(spec.image)).digest('hex'), spec.prompt.trim(), spec.seconds ?? null])).digest('hex').slice(0, 24);
  const cachedMp4 = join(deps.cacheDir, `${key}.mp4`);
  const meta = join(deps.cacheDir, `${key}.json`);
  if (existsSync(cachedMp4) && existsSync(meta)) {
    mkdirSync(dirname(out), { recursive: true });
    copyFileSync(cachedMp4, out);
    return { ...(JSON.parse(readFileSync(meta, 'utf8')) as ClipResult), file: out, fromCache: true, costUsd: 0 };
  }

  await deps.budget.check({ provider: provider.id, unit: 'clips', units: 1, estimateUsd: provider.estimateUsd?.(spec.seconds ?? 5) ?? 0, ...(provider.monthlyUnitLimit ? { defaultUnitLimit: provider.monthlyUnitLimit } : {}) });
  mkdirSync(deps.cacheDir, { recursive: true });
  const made = await provider.generate({ image: spec.image, prompt: spec.prompt.trim(), out: cachedMp4, ...(spec.seconds !== undefined ? { seconds: spec.seconds } : {}) });
  await deps.budget.record({ provider: provider.id, unit: 'clips', units: 1, usd: made.costUsd }); // a failed call throws above and is not recorded
  writeFileSync(meta, `${JSON.stringify(made, null, 2)}\n`);
  mkdirSync(dirname(out), { recursive: true });
  copyFileSync(cachedMp4, out);
  return { ...made, file: out };
}
