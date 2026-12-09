import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { apiKey, mask, sniffImage, type Aspect, type ImageProvider, type ImageResult } from './types.js';

/**
 * Makes pictures with Gemini's image model over plain HTTP (generateContent), no SDK.
 * The key goes in the x-goog-api-key header, never in the URL, and is masked in errors.
 * Google marks such images with an invisible watermark (SynthID); videos using them need the platform's AI label.
 * Model names change: set `model` to one your key can use (see ai.google.dev/gemini-api/docs/models).
 */
export const GEMINI_DEFAULT_MODEL = 'gemini-2.5-flash-image';
/** Matches the price Google listed for a 1024 px image of the default model when this was written; set usdPerImage from the pricing page. */
export const GEMINI_DEFAULT_USD_PER_IMAGE = 0.039;
/** Keeps a bill small by default; raise it knowingly. */
export const GEMINI_DEFAULT_MONTHLY_IMAGES = 30;
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
/** One style for a whole channel: appended to every prompt. */
export const NEUTRAL_STYLE = 'no text, no logos, no watermarks, no people, calm uncluttered composition with empty space in the center';

export interface GeminiOptions {
  /** Default: GOOGLE_API_KEY, then GEMINI_API_KEY. */
  apiKey?: string;
  model?: string;
  /** Added to every prompt (palette, mood, "no text"). Default: a plain background style. */
  style?: string;
  fetchFn?: typeof fetch;
  usdPerImage?: number;
  monthlyLimit?: number;
  /** Default true; check Google's terms for your use. */
  publishable?: boolean;
  timeoutMs?: number;
}

interface Part {
  inlineData?: { mimeType?: string; data?: string };
  text?: string;
}
interface GeminiReply {
  candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { status?: string; message?: string };
}

export class GeminiImages implements ImageProvider {
  readonly id = 'gemini-image';
  readonly cacheKey: string;
  readonly monthlyUnitLimit: number;
  private readonly model: string;
  private readonly style: string;
  private readonly key: string;
  private readonly fetchFn: typeof fetch;
  private readonly price: number;
  private readonly publishable: boolean;
  private readonly timeout: number;

  constructor(o: GeminiOptions = {}) {
    this.key = apiKey(o.apiKey, ['GOOGLE_API_KEY', 'GEMINI_API_KEY'], 'Google');
    this.model = o.model ?? GEMINI_DEFAULT_MODEL;
    this.style = o.style ?? NEUTRAL_STYLE;
    this.fetchFn = o.fetchFn ?? fetch;
    this.price = o.usdPerImage ?? GEMINI_DEFAULT_USD_PER_IMAGE;
    this.monthlyUnitLimit = o.monthlyLimit ?? GEMINI_DEFAULT_MONTHLY_IMAGES;
    this.publishable = o.publishable ?? true;
    this.timeout = o.timeoutMs ?? 90_000;
    this.cacheKey = `${this.model}|${this.style}`;
  }

  estimateUsd(n: number): number {
    return n * this.price;
  }

  async generate(prompt: string, outBase: string, o: { aspect?: Aspect } = {}): Promise<ImageResult> {
    const res = await this.fetchFn(`${BASE}/${encodeURIComponent(this.model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: this.style ? `${prompt}. ${this.style}` : prompt }] }],
        generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: o.aspect ?? '9:16' } },
      }),
      signal: AbortSignal.timeout(this.timeout),
    });
    const body = (await res.json().catch(() => ({}))) as GeminiReply;
    if (!res.ok) throw new Error(mask(`Gemini image error (${res.status}${body.error?.status ? ` ${body.error.status}` : ''}): ${body.error?.message ?? 'no details'}`, this.key).slice(0, 400));
    if (body.promptFeedback?.blockReason) throw new Error(`Gemini refused the prompt (${body.promptFeedback.blockReason}). Rephrase it.`);
    const cand = body.candidates?.[0];
    const data = cand?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
    if (!data) throw new Error(`Gemini returned no image${cand?.finishReason ? ` (${cand.finishReason})` : ''}${cand?.content?.parts?.find((p) => p.text)?.text ? `: ${cand.content!.parts!.find((p) => p.text)!.text!.slice(0, 160)}` : ''}.`);
    const bytes = Buffer.from(data, 'base64');
    const kind = sniffImage(bytes); // trust the bytes, not the claimed type
    if (!kind) throw new Error('Gemini returned data that is not a PNG, JPEG or WebP image.');
    const file = `${outBase}.${kind.ext}`;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
    return {
      file,
      mime: kind.mime,
      source: 'generated',
      provider: this.id,
      license: "Generated with Google's Gemini; Google's terms apply. Carries an invisible SynthID watermark.",
      aiGenerated: true,
      publishable: this.publishable,
      costUsd: this.price,
    };
  }
}
