import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { sniffImage } from './types.js';

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

/** Downloads a picture to `<outBase>.<ext>`, trusting the bytes (not the server) for the type. */
export async function downloadImage(url: string, outBase: string, o: { fetchFn: typeof fetch; headers?: Record<string, string>; timeoutMs?: number }): Promise<{ file: string; mime: string }> {
  if (!/^https:\/\//.test(url)) throw new Error(`Refusing to download from a non-https address: ${url.slice(0, 80)}`);
  const res = await o.fetchFn(url, { headers: o.headers, signal: AbortSignal.timeout(o.timeoutMs ?? 60_000), redirect: 'follow' });
  if (!res.ok) throw new Error(`Could not download the picture (HTTP ${res.status}).`);
  const declared = Number(res.headers?.get?.('content-length') ?? 0);
  if (declared > MAX_IMAGE_BYTES) throw new Error(`The picture is too large (${(declared / 1e6).toFixed(0)} MB).`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error(`The picture is too large (${(bytes.length / 1e6).toFixed(0)} MB).`);
  const kind = sniffImage(bytes);
  if (!kind) throw new Error('The download is not a PNG, JPEG or WebP picture.');
  const file = `${outBase}.${kind.ext}`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
  return { file, mime: kind.mime };
}

/** What shape a candidate should have for the wanted aspect: 'tall', 'wide' or 'square'. */
export const orientationOf = (aspect: string | undefined): 'tall' | 'wide' | 'square' => {
  const [w, h] = (aspect ?? '9:16').split(':').map(Number) as [number, number];
  return w === h ? 'square' : w < h ? 'tall' : 'wide';
};

/**
 * Best candidate. The search service ranks by relevance, so among pictures that are sharp enough and close enough in shape
 * the first one wins; otherwise sharpness matters most, then shape.
 */
export function pickBest<T extends { width: number; height: number }>(items: T[], aspect: string | undefined, minShortSide = 720): T | null {
  const [aw, ah] = (aspect ?? '9:16').split(':').map(Number) as [number, number];
  const want = aw / ah;
  const score = (i: T, rank: number) => {
    const off = Math.abs(Math.log(i.width / i.height / want));
    return (Math.min(i.width, i.height) >= minShortSide ? 0 : 1000) + (off < 0.4 ? 0 : 50 + off) + rank * 0.001;
  };
  return items.map((i, rank) => ({ i, s: score(i, rank) })).sort((a, b) => a.s - b.s)[0]?.i ?? null;
}

/**
 * Search services match every word, so a long phrase often finds nothing. The phrase itself first, then shorter ones
 * (first 3, 2, 1 words), at most 4 tries so a rate limit is not burned.
 */
export function queryFallbacks(query: string): string[] {
  const words = query.trim().split(/\s+/).filter(Boolean);
  const out = [words.join(' ')];
  for (const n of [3, 2, 1]) if (words.length > n) out.push(words.slice(0, n).join(' '));
  return [...new Set(out)];
}
