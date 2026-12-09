import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sniffImage, type Aspect, type ImageProvider, type ImageResult, type ImageSearch } from '@ro/images';
import type { Backdrop } from '@ro/pipeline/script';
import type { Budget } from './budget.js';

/** What to put behind the video. Give exactly one of prompt, query or file. */
export interface BackgroundSpec {
  /** Describe the picture; an image generator draws it (paid, counted by the budget). */
  prompt?: string;
  /** Search words; a stock-photo search finds an openly licensed picture (free). */
  query?: string;
  /** Your own picture file. */
  file?: string;
  /** Mark your own file as AI-made (for the platform's AI label). Only used with `file`. */
  aiGenerated?: boolean;
  /** How much the page colour covers the picture, 0 to 0.9. Default 0.6. */
  dim?: number;
}

export interface BackgroundDeps {
  /** Where fetched pictures are kept so the same request is never paid for twice. */
  cacheDir: string;
  /** The template bundle's public folder; the picture is copied to <publicDir>/backdrops/. */
  publicDir: string;
  budget: Budget;
  generate?: ImageProvider;
  search?: ImageSearch;
  aspect?: Aspect;
}

export interface ResolvedBackground {
  backdrop: Backdrop;
  image: ImageResult;
}

const sha = (...parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24);

/** The picture file placed where the templates can read it. */
function place(file: string, key: string, deps: BackgroundDeps): string {
  const kind = sniffImage(readFileSync(file));
  if (!kind) throw new Error(`${file} is not a PNG, JPEG or WebP picture.`);
  const rel = `backdrops/${key}.${kind.ext}`;
  mkdirSync(join(deps.publicDir, 'backdrops'), { recursive: true });
  copyFileSync(file, join(deps.publicDir, rel));
  return rel;
}

/** Turns a background request into a picture the templates can show, spending only what the budget allows. */
export async function resolveBackground(spec: BackgroundSpec, deps: BackgroundDeps): Promise<ResolvedBackground> {
  const given = [spec.prompt, spec.query, spec.file].filter((x) => x !== undefined);
  if (given.length !== 1) throw new Error('background: give exactly one of "prompt", "query" or "file".');
  if (spec.dim !== undefined && !(spec.dim >= 0 && spec.dim <= 0.9)) throw new Error('background.dim must be between 0 and 0.9.');
  const dim = spec.dim ?? 0.6;
  const aspect = deps.aspect ?? '9:16';

  let image: ImageResult;
  if (spec.file !== undefined) {
    if (!existsSync(spec.file)) throw new Error(`background file not found: ${spec.file}`);
    const kind = sniffImage(readFileSync(spec.file));
    if (!kind) throw new Error(`${spec.file} is not a PNG, JPEG or WebP picture.`);
    image = { file: spec.file, mime: kind.mime, source: 'file', provider: 'file', license: 'Your own picture', aiGenerated: spec.aiGenerated ?? false, publishable: true, costUsd: 0 };
  } else {
    const isPrompt = spec.prompt !== undefined;
    const source = isPrompt ? deps.generate : deps.search;
    const text = (isPrompt ? spec.prompt : spec.query)!.trim();
    if (!text) throw new Error(`background.${isPrompt ? 'prompt' : 'query'} is empty.`);
    if (!source) throw new Error(isPrompt ? 'background.prompt needs an image generator: createStudio({ images: { generate: new GeminiImages() } }).' : 'background.query needs an image search: createStudio({ images: { search: new OpenverseImages() } }).');

    const key = sha(isPrompt ? 'generate' : 'search', source.id, source.cacheKey, text, aspect);
    const meta = join(deps.cacheDir, `${key}.json`);
    const cached = existsSync(meta) ? (JSON.parse(readFileSync(meta, 'utf8')) as ImageResult) : undefined;
    if (cached && existsSync(cached.file)) {
      image = { ...cached, fromCache: true, costUsd: 0 };
    } else {
      await deps.budget.check({ provider: source.id, unit: 'images', units: 1, estimateUsd: source.estimateUsd?.(1) ?? 0, ...(source.monthlyUnitLimit ? { defaultUnitLimit: source.monthlyUnitLimit } : {}) });
      mkdirSync(deps.cacheDir, { recursive: true });
      const base = join(deps.cacheDir, key);
      image = isPrompt ? await (source as ImageProvider).generate(text, base, { aspect }) : await (source as ImageSearch).find(text, base, { aspect });
      await deps.budget.record({ provider: source.id, unit: 'images', units: 1, usd: image.costUsd }); // a failed call throws above and is not recorded
      writeFileSync(meta, `${JSON.stringify(image, null, 2)}\n`);
    }
  }

  const src = place(image.file, sha(image.file), deps);
  return {
    image,
    backdrop: { src, dim, ...(image.attribution ? { credit: image.attribution } : {}), ...(image.aiGenerated ? { aiGenerated: true } : {}) },
  };
}
