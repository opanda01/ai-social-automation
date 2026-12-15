import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE } from './paths.js';
import type { SynthContext, SynthResult, TtsProvider } from './providers.js';

/**
 * Gemini text-to-speech over plain HTTP (generateContent with an AUDIO response), no SDK.
 * Prebuilt voices have names (Charon, Leda, Fenrir, ...); one voice per provider, so a `voiceRouter` can give each character its own.
 * The key goes in the x-goog-api-key header, never in the URL, and is masked in errors.
 * The reply is raw 24 kHz 16-bit mono PCM; it is wrapped in a WAV header here, so no ffmpeg is needed.
 * Model names change: set `model` to one your key can use (see ai.google.dev/gemini-api/docs/speech-generation).
 */
export const GEMINI_TTS_DEFAULT_MODEL = 'gemini-2.5-flash-preview-tts';
export const GEMINI_TTS_DEFAULT_VOICE = 'Charon';
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const VOICE_NAME = /^[A-Za-z][A-Za-z0-9_-]{1,31}$/;

export interface GeminiTtsOptions {
  /** Default: GOOGLE_API_KEY, then GEMINI_API_KEY. */
  apiKey?: string;
  model?: string;
  /** Style direction put in front of every line, e.g. "Say calmly:". It is not spoken. Default: none. */
  style?: string;
  fetchFn?: typeof fetch;
  /** Same text + voice + model + style is not asked (or billed) twice. Default: <cache>/gemini-tts. */
  cacheDir?: string;
  /** Monthly characters that keep a bill small. Default 200 000; set it to your plan. */
  monthlyLimit?: number;
  /** For budget estimates; set it from Google's pricing page. Default 0 (free tier). */
  usdPerMillionChars?: number;
  /** Default true; check Google's terms for your use. Output carries an invisible SynthID watermark. */
  publishable?: boolean;
  timeoutMs?: number;
}

/** Wraps raw PCM (16-bit mono) in a WAV header. */
export function pcmToWav(pcm: Buffer, sampleRate = 24000): Buffer {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'ascii');
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVEfmt ', 8, 'ascii');
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(sampleRate, 24);
  h.writeUInt32LE(sampleRate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36, 'ascii');
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

interface Reply {
  candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { status?: string; message?: string };
}

export class GeminiTtsProvider implements TtsProvider {
  readonly id = 'gemini-tts';
  readonly voiceId: string;
  readonly license = "Gemini speech generation: use under Google's terms; output carries an invisible SynthID watermark";
  readonly publishable: boolean;
  readonly monthlyUnitLimit: number;
  private readonly key: string;
  private readonly model: string;
  private readonly style: string;
  private readonly fetchFn: typeof fetch;
  private readonly cacheDir: string;
  private readonly price: number;
  private readonly timeout: number;

  constructor(voiceId: string | null = null, o: GeminiTtsOptions = {}) {
    const key = o.apiKey ?? process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
    if (!key) throw new Error('No Google key. Set GOOGLE_API_KEY or GEMINI_API_KEY (or pass apiKey) for Gemini speech.');
    this.key = key;
    this.voiceId = voiceId ?? GEMINI_TTS_DEFAULT_VOICE;
    if (!VOICE_NAME.test(this.voiceId)) throw new Error(`Gemini voice "${this.voiceId}" is not a voice name (letters, digits, - and _), e.g. ${GEMINI_TTS_DEFAULT_VOICE}.`);
    this.model = o.model ?? GEMINI_TTS_DEFAULT_MODEL;
    this.style = o.style ?? '';
    this.fetchFn = o.fetchFn ?? fetch;
    this.cacheDir = o.cacheDir ?? join(CACHE, 'gemini-tts');
    this.monthlyUnitLimit = o.monthlyLimit ?? 200_000;
    this.price = o.usdPerMillionChars ?? 0;
    this.publishable = o.publishable ?? true;
    this.timeout = o.timeoutMs ?? 90_000;
  }

  estimateUsd(chars: number): number {
    return (chars * this.price) / 1_000_000;
  }

  /** Gemini has no speed setting, so speed is not part of the request; the video layer fits lines by time. */
  async synthesize(text: string, outWav: string, _speed = 1, _ctx: SynthContext = {}): Promise<SynthResult> {
    const cached = join(this.cacheDir, `${createHash('sha256').update(JSON.stringify([this.model, this.voiceId, this.style, text])).digest('hex').slice(0, 32)}.wav`);
    if (existsSync(cached)) {
      copyFileSync(cached, outWav);
      return { cached: true };
    }
    const res = await this.fetchFn(`${BASE}/${encodeURIComponent(this.model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: this.style ? `${this.style} ${text}` : text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: this.voiceId } } } },
      }),
      signal: AbortSignal.timeout(this.timeout),
    });
    const body = (await res.json().catch(() => ({}))) as Reply;
    if (!res.ok) throw new Error(`Gemini speech error (${res.status}${body.error?.status ? ` ${body.error.status}` : ''}): ${(body.error?.message ?? 'no details').split(this.key).join('***')}`.slice(0, 400));
    if (body.promptFeedback?.blockReason) throw new Error(`Gemini refused the text (${body.promptFeedback.blockReason}). Rephrase it.`);
    const part = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
    if (!part?.data) throw new Error(`Gemini returned no audio${body.candidates?.[0]?.finishReason ? ` (${body.candidates[0].finishReason})` : ''}.`);
    const raw = Buffer.from(part.data, 'base64');
    let wav: Buffer;
    if (raw.toString('ascii', 0, 4) === 'RIFF') wav = raw;
    else {
      const rate = Number(/rate=(\d+)/.exec(part.mimeType ?? '')?.[1] ?? 24000);
      wav = pcmToWav(raw, rate);
    }
    writeFileSync(outWav, wav);
    mkdirSync(this.cacheDir, { recursive: true });
    writeFileSync(cached, wav);
    return {};
  }
}
