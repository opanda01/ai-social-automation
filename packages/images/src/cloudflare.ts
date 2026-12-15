import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { apiKey, mask, sniffImage, type Aspect, type ImageProvider, type ImageResult } from './types.js';

/**
 * Makes pictures with Cloudflare Workers AI (FLUX.1 schnell) over plain HTTP, no SDK.
 * Workers AI has a daily free allowance, so this is the cheap way to get generated backdrops.
 * The token goes in the Authorization header and is masked in errors.
 * The model draws a square picture whatever you ask for; a video template covers 9:16 with it (`cover`).
 * Model names and free allowances change: set `model` and check Cloudflare's pricing page.
 */
export const CLOUDFLARE_DEFAULT_MODEL = '@cf/black-forest-labs/flux-1-schnell';
/** Free allowance first: a small monthly count keeps a surprise bill away once you pass it. */
export const CLOUDFLARE_DEFAULT_MONTHLY_IMAGES = 300;
const MAX_PROMPT = 2048;

export interface CloudflareOptions {
  /** Default: CLOUDFLARE_API_TOKEN. Needs the "Workers AI" permission. */
  apiToken?: string;
  /** Default: CLOUDFLARE_ACCOUNT_ID. */
  accountId?: string;
  model?: string;
  /** Added to every prompt. Default: none. */
  style?: string;
  /** Denoising steps; FLUX schnell takes 1 to 8 (4 is the usual). */
  steps?: number;
  fetchFn?: typeof fetch;
  /** Price per picture beyond the free allowance, for budget estimates. Default 0. */
  usdPerImage?: number;
  monthlyLimit?: number;
  /** Default true; FLUX.1 schnell is Apache-2.0, but check Cloudflare's terms for your use. */
  publishable?: boolean;
  timeoutMs?: number;
}

export class CloudflareImages implements ImageProvider {
  readonly id = 'cloudflare-image';
  readonly cacheKey: string;
  readonly monthlyUnitLimit: number;
  private readonly model: string;
  private readonly style: string;
  private readonly token: string;
  private readonly account: string;
  private readonly steps: number;
  private readonly fetchFn: typeof fetch;
  private readonly price: number;
  private readonly publishable: boolean;
  private readonly timeout: number;

  constructor(o: CloudflareOptions = {}) {
    this.token = apiKey(o.apiToken, ['CLOUDFLARE_API_TOKEN'], 'Cloudflare');
    this.account = apiKey(o.accountId, ['CLOUDFLARE_ACCOUNT_ID'], 'Cloudflare account id');
    if (!/^[A-Za-z0-9]+$/.test(this.account)) throw new Error('The Cloudflare account id must be letters and digits only (find it on the dashboard).');
    this.model = o.model ?? CLOUDFLARE_DEFAULT_MODEL;
    this.style = o.style ?? '';
    this.steps = Math.min(8, Math.max(1, Math.round(o.steps ?? 4)));
    this.fetchFn = o.fetchFn ?? fetch;
    this.price = o.usdPerImage ?? 0;
    this.monthlyUnitLimit = o.monthlyLimit ?? CLOUDFLARE_DEFAULT_MONTHLY_IMAGES;
    this.publishable = o.publishable ?? true;
    this.timeout = o.timeoutMs ?? 90_000;
    this.cacheKey = `${this.model}|${this.steps}|${this.style}`;
  }

  estimateUsd(n: number): number {
    return n * this.price;
  }

  async generate(prompt: string, outBase: string, _o: { aspect?: Aspect } = {}): Promise<ImageResult> {
    const text = (this.style ? `${prompt}. ${this.style}` : prompt).slice(0, MAX_PROMPT);
    const res = await this.fetchFn(`https://api.cloudflare.com/client/v4/accounts/${this.account}/ai/run/${this.model}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: text, steps: this.steps }),
      signal: AbortSignal.timeout(this.timeout),
    });
    const body = (await res.json().catch(() => ({}))) as { result?: { image?: string }; image?: string; errors?: { message?: string }[] };
    if (!res.ok) throw new Error(mask(`Cloudflare image error (${res.status}): ${body.errors?.[0]?.message ?? 'no details'}`, this.token).slice(0, 400));
    const data = body.result?.image ?? body.image;
    if (!data) throw new Error('Cloudflare returned no image.');
    const bytes = Buffer.from(data, 'base64');
    const kind = sniffImage(bytes); // trust the bytes, not the claimed type
    if (!kind) throw new Error('Cloudflare returned data that is not a PNG, JPEG or WebP image.');
    const file = `${outBase}.${kind.ext}`;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
    return {
      file,
      mime: kind.mime,
      source: 'generated',
      provider: this.id,
      license: "Generated with Cloudflare Workers AI (FLUX.1 schnell, Apache-2.0); Cloudflare's terms apply.",
      aiGenerated: true,
      publishable: this.publishable,
      costUsd: this.price,
    };
  }
}
