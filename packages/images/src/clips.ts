import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { apiKey, mask, sniffImage } from './types.js';

/** A short moving clip made from a still picture. */
export interface ClipResult {
  /** Path of the saved .mp4. */
  file: string;
  provider: string;
  license: string;
  /** Made by an AI model: such videos need the platform's AI label. */
  aiGenerated: boolean;
  publishable: boolean;
  /** What the call cost. */
  costUsd: number;
  seconds: number;
  fromCache?: boolean;
}

/** Turns a still picture into a short clip. Slow (a minute or more) and paid: the studio asks the budget first. */
export interface VideoClipProvider {
  id: string;
  /** Anything that changes the clip for the same inputs (model): part of the cache key. */
  cacheKey: string;
  estimateUsd?(seconds: number): number;
  /** Clips per month that keep a bill small. Applies when the studio sets no limit. */
  monthlyUnitLimit?: number;
  /** Save the clip as `out` (an .mp4 path). */
  generate(o: { image: string; prompt: string; out: string; seconds?: number }): Promise<ClipResult>;
}

/**
 * fal.ai image-to-video over plain HTTP (queue API), no SDK. The model is a setting: names, prices and inputs change.
 * The key goes in the Authorization header and is masked in errors. It is only ever sent to fal.ai hosts, never to an
 * address a reply names. The queue address is written next to the output while waiting, so a call that was cut off
 * (a closed laptop) picks the same job up again instead of paying twice.
 */
export const FAL_DEFAULT_MODEL = 'fal-ai/kling-video/v2.5-turbo/standard/image-to-video';
export const FAL_DEFAULT_MONTHLY_CLIPS = 10;
export const MAX_CLIP_BYTES = 100 * 1024 * 1024;
const QUEUE = 'https://queue.fal.run';
const MODEL = /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)+$/;
const FAL_HOST = /^https:\/\/([a-z0-9-]+\.)*fal\.(run|ai|media)\//;

export interface FalOptions {
  /** Default: FAL_KEY, then FAL_AI. */
  apiKey?: string;
  model?: string;
  /** Words added to every motion prompt (e.g. "Keep the character and art style unchanged."). */
  style?: string;
  /** Things the model should avoid. Sent as `negative_prompt`; leave empty for models without it. */
  negativePrompt?: string;
  /** Seconds when the call gives none. Default 5. */
  seconds?: number;
  fetchFn?: typeof fetch;
  /** Price of one clip of the default length, for budget estimates. Default 0: SET IT from fal.ai's pricing page, so the dollar budget counts clips. */
  usdPerClip?: number;
  monthlyLimit?: number;
  /** Default true; check the model's terms for your use. */
  publishable?: boolean;
  /** How often the queue is asked. Default 4000 ms. */
  pollMs?: number;
  /** Give up waiting after this long. Default 10 minutes. */
  waitMs?: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class FalClips implements VideoClipProvider {
  readonly id = 'fal-clip';
  readonly cacheKey: string;
  readonly monthlyUnitLimit: number;
  private readonly key: string;
  private readonly model: string;
  private readonly o: FalOptions;
  private readonly fetchFn: typeof fetch;
  private readonly price: number;

  constructor(o: FalOptions = {}) {
    this.key = apiKey(o.apiKey, ['FAL_KEY', 'FAL_AI'], 'fal.ai');
    this.model = o.model ?? FAL_DEFAULT_MODEL;
    if (!MODEL.test(this.model)) throw new Error(`fal.ai model "${this.model}" is not a model path like ${FAL_DEFAULT_MODEL}.`);
    this.o = o;
    this.fetchFn = o.fetchFn ?? fetch;
    this.price = o.usdPerClip ?? 0;
    this.monthlyUnitLimit = o.monthlyLimit ?? FAL_DEFAULT_MONTHLY_CLIPS;
    this.cacheKey = `${this.model}|${o.style ?? ''}|${o.negativePrompt ?? ''}`;
  }

  estimateUsd(_seconds: number): number {
    return this.price;
  }

  private headers() {
    return { authorization: `Key ${this.key}`, 'content-type': 'application/json' };
  }

  async generate(o: { image: string; prompt: string; out: string; seconds?: number }): Promise<ClipResult> {
    const seconds = o.seconds ?? this.o.seconds ?? 5;
    const bytes = readFileSync(o.image);
    const kind = sniffImage(bytes);
    if (!kind) throw new Error(`${o.image} is not a PNG, JPEG or WebP picture.`);
    const jobFile = `${o.out}.job.json`;
    mkdirSync(dirname(o.out), { recursive: true });

    // Start a job, unless an earlier run left one waiting
    let job: { status_url: string; response_url: string };
    if (existsSync(jobFile)) job = JSON.parse(readFileSync(jobFile, 'utf8'));
    else {
      const res = await this.fetchFn(`${QUEUE}/${this.model}`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({
          prompt: this.o.style ? `${o.prompt} ${this.o.style}` : o.prompt,
          image_url: `data:${kind.mime};base64,${bytes.toString('base64')}`,
          duration: String(seconds),
          ...(this.o.negativePrompt ? { negative_prompt: this.o.negativePrompt } : {}),
        }),
        signal: AbortSignal.timeout(60_000),
      });
      const body = (await res.json().catch(() => ({}))) as { status_url?: string; response_url?: string; detail?: unknown };
      if (!res.ok || !body.status_url || !body.response_url) throw new Error(this.fail(`fal.ai did not accept the job (${res.status})`, body.detail));
      job = { status_url: body.status_url, response_url: body.response_url };
      this.trusted(job.status_url);
      this.trusted(job.response_url);
      writeFileSync(jobFile, JSON.stringify(job));
    }
    this.trusted(job.status_url);
    this.trusted(job.response_url);

    // Wait for it
    const until = Date.now() + (this.o.waitMs ?? 600_000);
    for (;;) {
      const r = await this.fetchFn(job.status_url, { headers: this.headers(), signal: AbortSignal.timeout(30_000) });
      const s = (await r.json().catch(() => ({}))) as { status?: string };
      if (s.status === 'COMPLETED') break;
      if (!r.ok || (s.status !== 'IN_QUEUE' && s.status !== 'IN_PROGRESS')) {
        rmSync(jobFile, { force: true }); // a failed job is not worth resuming
        throw new Error(this.fail(`fal.ai job failed (${r.status}${s.status ? ` ${s.status}` : ''})`, s));
      }
      if (Date.now() > until) throw new Error(`fal.ai is still working after ${Math.round((this.o.waitMs ?? 600_000) / 1000)} s. Run the same call again later: the job is kept and is not paid twice.`);
      await sleep(this.o.pollMs ?? 4000);
    }

    // Fetch the result and the file
    const rr = await this.fetchFn(job.response_url, { headers: this.headers(), signal: AbortSignal.timeout(60_000) });
    const out = (await rr.json().catch(() => ({}))) as { video?: { url?: string } };
    const url = out.video?.url;
    if (!rr.ok || !url) throw new Error(this.fail(`fal.ai returned no video (${rr.status})`, out));
    if (!/^https:\/\//.test(url)) throw new Error('fal.ai named a video address that is not https; refusing it.');
    const dl = await this.fetchFn(url, { signal: AbortSignal.timeout(120_000) }); // no key goes to the file host
    if (!dl.ok) throw new Error(`Could not download the clip (HTTP ${dl.status}).`);
    const declared = Number(dl.headers?.get?.('content-length') ?? 0);
    if (declared > MAX_CLIP_BYTES) throw new Error(`The clip is too large (${(declared / 1e6).toFixed(0)} MB).`);
    const video = Buffer.from(await dl.arrayBuffer());
    if (video.length > MAX_CLIP_BYTES) throw new Error(`The clip is too large (${(video.length / 1e6).toFixed(0)} MB).`);
    if (video.toString('ascii', 4, 8) !== 'ftyp') throw new Error('The download is not an MP4 clip.');
    writeFileSync(o.out, video);
    rmSync(jobFile, { force: true });
    return {
      file: o.out,
      provider: this.id,
      license: `Generated through fal.ai (${this.model}); fal.ai's and the model's terms apply.`,
      aiGenerated: true,
      publishable: this.o.publishable ?? true,
      costUsd: this.price,
      seconds,
    };
  }

  /** The key only goes to fal.ai addresses. */
  private trusted(url: string): void {
    if (!FAL_HOST.test(url)) throw new Error(`fal.ai named an address outside fal.ai (${url.slice(0, 60)}); refusing it so the key is not sent there.`);
  }

  private fail(what: string, detail: unknown): string {
    const text = typeof detail === 'string' ? detail : detail === undefined ? '' : JSON.stringify(detail);
    return mask(`${what}${text ? `: ${text}` : ''}`, this.key).slice(0, 400);
  }
}
