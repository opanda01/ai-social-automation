export type Aspect = '9:16' | '16:9' | '1:1' | '3:4' | '4:3';

/** A picture on disk, with what you need to decide whether and how it may be used. */
export interface ImageResult {
  /** Path of the saved image file. */
  file: string;
  mime: string;
  /** Who made the choice: a model drew it, a search found it, or you gave the file. */
  source: 'generated' | 'search' | 'file';
  provider: string;
  /** Terms the picture comes under (a licence name, or the service's terms). */
  license: string;
  /** Text to show if the licence asks for credit. */
  attribution?: string;
  /** Where it came from (a page to link to). */
  sourceUrl?: string;
  /** Made by an AI model: such videos need the platform's AI label. */
  aiGenerated: boolean;
  /** Whether videos using it may be published, as far as this provider can tell. */
  publishable: boolean;
  /** What the call cost (0 for free). */
  costUsd: number;
  /** Answered from the cache: no call was made. */
  fromCache?: boolean;
}

/** Makes a picture from a description. */
export interface ImageProvider {
  id: string;
  /** Anything that changes the picture for the same prompt (model, style): part of the cache key. */
  cacheKey: string;
  /** Estimated cost in USD of `n` pictures. */
  estimateUsd?(n: number): number;
  /** Monthly pictures that keep a free quota or a budget safe. Applies when the studio sets no limit. */
  monthlyUnitLimit?: number;
  /** Save the picture as `<outBase>.<ext>` (the provider picks the extension). */
  generate(prompt: string, outBase: string, o?: { aspect?: Aspect }): Promise<ImageResult>;
}

/** Finds an existing picture for a search phrase. */
export interface ImageSearch {
  id: string;
  cacheKey: string;
  estimateUsd?(n: number): number;
  monthlyUnitLimit?: number;
  /** Save the best match as `<outBase>.<ext>`. Throws if nothing fits. */
  find(query: string, outBase: string, o?: { aspect?: Aspect }): Promise<ImageResult>;
}

const SIGNATURES: [string, number[], number?][] = [
  ['image/png', [0x89, 0x50, 0x4e, 0x47]],
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/webp', [0x52, 0x49, 0x46, 0x46]], // RIFF....WEBP, checked below
];

/** The real type of image bytes, whatever a server claims. Null if it is not a picture we accept. */
export function sniffImage(b: Buffer): { mime: string; ext: string } | null {
  for (const [mime, sig] of SIGNATURES) {
    if (!sig.every((x, i) => b[i] === x)) continue;
    if (mime === 'image/webp' && b.toString('ascii', 8, 12) !== 'WEBP') continue;
    return { mime, ext: mime === 'image/jpeg' ? 'jpg' : mime.slice(6) };
  }
  return null;
}

/** An API key from the option, then the environment (first name that is set). */
export function apiKey(explicit: string | undefined, envNames: string[], what: string): string {
  const key = explicit ?? envNames.map((n) => process.env[n]).find(Boolean);
  if (!key) throw new Error(`No ${what} key. Set ${envNames.join(' or ')}, or pass apiKey.`);
  return key;
}

/** Hide a key that a server echoed back in an error. */
export const mask = (text: string, key: string): string => text.split(key).join('***');
