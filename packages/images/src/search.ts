import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, extname, join } from 'node:path';
import { downloadImage, orientationOf, pickBest, queryFallbacks } from './download.js';
import { apiKey, mask, sniffImage, type Aspect, type ImageResult, type ImageSearch } from './types.js';
import { readFileSync } from 'node:fs';

const UA = 'social-inter-box (open source video tool)';

/* ------------------------------- Openverse ------------------------------- */

export interface OpenverseOptions {
  /** Licences you accept. Default: CC0, public domain and CC BY (credit required). BY-SA, NC and ND are left out. */
  licenses?: ('cc0' | 'pdm' | 'by' | 'by-sa')[];
  fetchFn?: typeof fetch;
  /** Smallest short side that counts as sharp enough. Default 720. */
  minShortSide?: number;
}

interface OpenverseItem {
  title?: string;
  creator?: string;
  license?: string;
  license_version?: string;
  license_url?: string;
  url?: string;
  foreign_landing_url?: string;
  width?: number;
  height?: number;
  attribution?: string;
}

/**
 * Openverse (openverse.org): openly licensed pictures from many sources, no key needed.
 * Only pictures whose licence allows commercial use are asked for. Credit is returned in `attribution` and
 * MUST be shown for CC BY pictures (the library hands it to you; showing it is up to you).
 */
export class OpenverseImages implements ImageSearch {
  readonly id = 'openverse';
  readonly cacheKey: string;
  private readonly licenses: string[];
  private readonly fetchFn: typeof fetch;
  private readonly min: number;

  constructor(o: OpenverseOptions = {}) {
    this.licenses = o.licenses ?? ['cc0', 'pdm', 'by'];
    this.fetchFn = o.fetchFn ?? fetch;
    this.min = o.minShortSide ?? 720;
    this.cacheKey = this.licenses.join(',');
  }

  async find(query: string, outBase: string, o: { aspect?: Aspect } = {}): Promise<ImageResult> {
    let best: (OpenverseItem & { url: string; width: number; height: number }) | null = null;
    for (const q of queryFallbacks(query)) {
      const u = new URL('https://api.openverse.org/v1/images/');
      u.searchParams.set('q', q);
      u.searchParams.set('license', this.licenses.join(','));
      u.searchParams.set('license_type', 'commercial');
      u.searchParams.set('aspect_ratio', orientationOf(o.aspect));
      u.searchParams.set('mature', 'false');
      u.searchParams.set('page_size', '20');
      const res = await this.fetchFn(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`Openverse search failed (HTTP ${res.status}).`);
      const items = (((await res.json()) as { results?: OpenverseItem[] }).results ?? []).filter((i): i is OpenverseItem & { url: string; width: number; height: number } => !!i.url && !!i.width && !!i.height);
      best = pickBest(items, o.aspect, this.min);
      if (best) break;
    }
    if (!best) throw new Error(`Openverse has no picture for "${query}" under ${this.licenses.join('/')} licences. Try other words.`);
    const got = await downloadImage(best.url, outBase, { fetchFn: this.fetchFn, headers: { 'user-agent': UA } });
    const lic = `CC ${(best.license ?? '').toUpperCase()}${best.license_version ? ` ${best.license_version}` : ''}`.trim();
    const needsCredit = best.license !== 'cc0' && best.license !== 'pdm';
    return {
      ...got,
      source: 'search',
      provider: this.id,
      license: best.license === 'cc0' ? 'CC0 (public domain dedication)' : best.license === 'pdm' ? 'Public domain mark' : lic,
      ...(needsCredit ? { attribution: best.attribution ?? `"${best.title ?? 'Untitled'}" by ${best.creator ?? 'unknown'} (${lic})` } : {}),
      ...(best.foreign_landing_url ? { sourceUrl: best.foreign_landing_url } : {}),
      aiGenerated: false,
      publishable: true,
      costUsd: 0,
    };
  }
}

/* --------------------------------- Pexels -------------------------------- */

export interface PexelsOptions {
  /** Default: PEXELS_API_KEY. Free at pexels.com/api. */
  apiKey?: string;
  fetchFn?: typeof fetch;
  minShortSide?: number;
}

interface PexelsPhoto {
  width: number;
  height: number;
  url: string;
  photographer?: string;
  src: { original: string; large2x: string; portrait?: string };
}

/**
 * Pexels (pexels.com): free stock photos under the Pexels licence (free for commercial use, credit not required but kind).
 * The key goes in the Authorization header. Pexels asks you not to resell pictures unchanged and not to imply an endorsement.
 */
export class PexelsImages implements ImageSearch {
  readonly id = 'pexels';
  readonly cacheKey = 'pexels';
  private readonly key: string;
  private readonly fetchFn: typeof fetch;
  private readonly min: number;

  constructor(o: PexelsOptions = {}) {
    this.key = apiKey(o.apiKey, ['PEXELS_API_KEY'], 'Pexels');
    this.fetchFn = o.fetchFn ?? fetch;
    this.min = o.minShortSide ?? 720;
  }

  async find(query: string, outBase: string, o: { aspect?: Aspect } = {}): Promise<ImageResult> {
    const orient = orientationOf(o.aspect);
    let best: PexelsPhoto | null = null;
    for (const q of queryFallbacks(query)) {
      const u = new URL('https://api.pexels.com/v1/search');
      u.searchParams.set('query', q);
      u.searchParams.set('orientation', orient === 'tall' ? 'portrait' : orient === 'wide' ? 'landscape' : 'square');
      u.searchParams.set('per_page', '15');
      const res = await this.fetchFn(u, { headers: { authorization: this.key, 'user-agent': UA }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(mask(`Pexels search failed (HTTP ${res.status}).`, this.key));
      best = pickBest(((await res.json()) as { photos?: PexelsPhoto[] }).photos ?? [], o.aspect, this.min);
      if (best) break;
    }
    if (!best) throw new Error(`Pexels has no picture for "${query}". Try other words.`);
    // For tall pictures ask Pexels for exactly 1080x1920; otherwise use their large size
    const url = orient === 'tall' ? `${best.src.original}${best.src.original.includes('?') ? '&' : '?'}auto=compress&cs=tinysrgb&fit=crop&h=1920&w=1080` : best.src.large2x;
    const got = await downloadImage(url, outBase, { fetchFn: this.fetchFn, headers: { 'user-agent': UA } });
    return {
      ...got,
      source: 'search',
      provider: this.id,
      license: 'Pexels License (free for commercial use; credit not required)',
      attribution: `Photo by ${best.photographer ?? 'unknown'} on Pexels`,
      sourceUrl: best.url,
      aiGenerated: false,
      publishable: true,
      costUsd: 0,
    };
  }
}

/* ------------------------------ Your own folder --------------------------- */

export interface FolderOptions {
  /** Your pictures. Names are the search words: `autumn-forest.jpg` answers "forest". */
  dir: string;
  /** What you know about the rights to these pictures. Default: yours. */
  license?: string;
  /** Mark the pictures as AI-made if they are (the platform's AI label). Default false. */
  aiGenerated?: boolean;
  publishable?: boolean;
}

/** Picks from your own pictures by file name. The same query always gives the same picture. */
export class FolderImages implements ImageSearch {
  readonly id = 'folder';
  readonly cacheKey: string;
  constructor(private readonly o: FolderOptions) {
    this.cacheKey = `folder:${o.dir}`;
  }

  async find(query: string, outBase: string): Promise<ImageResult> {
    const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const files = readdirSync(this.o.dir).filter((f) => ['.jpg', '.jpeg', '.png', '.webp'].includes(extname(f).toLowerCase())).sort();
    if (!files.length) throw new Error(`No pictures in ${this.o.dir}.`);
    const score = (f: string) => words.filter((w) => f.toLowerCase().includes(w)).length;
    const top = Math.max(...files.map(score));
    // No file matches: the same query still gets the same picture, so a video does not change between runs
    const pool = top > 0 ? files.filter((f) => score(f) === top) : files;
    const pick = pool[createHash('sha256').update(query).digest().readUInt32BE(0) % pool.length]!;
    const src = join(this.o.dir, pick);
    const kind = sniffImage(readFileSync(src));
    if (!kind) throw new Error(`${src} is not a PNG, JPEG or WebP picture.`);
    const file = `${outBase}.${kind.ext}`;
    mkdirSync(dirname(file), { recursive: true });
    copyFileSync(src, file);
    return { file, mime: kind.mime, source: 'file', provider: this.id, license: this.o.license ?? 'Your own picture', aiGenerated: this.o.aiGenerated ?? false, publishable: this.o.publishable ?? true, costUsd: 0 };
  }
}
