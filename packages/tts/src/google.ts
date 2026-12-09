import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE } from './paths.js';
import type { SynthContext, SynthResult, TtsProvider } from './providers.js';

/**
 * Google Cloud Text-to-Speech over plain HTTP (REST text:synthesize), no SDK.
 * Only Standard, WaveNet and Chirp 3 HD voices are accepted by default (the ones with a free monthly quota).
 * The key goes in the x-goog-api-key header, never in the URL, and is masked in errors.
 * Output is LINEAR16 (a WAV with a header, mono 24 kHz).
 */
const FREE_VOICE = /^[a-z]{2,3}-[A-Z]{2}-(Standard|Wavenet)-[A-Z]$/;
const CHIRP_VOICE = /^[a-z]{2,3}-[A-Z]{2}-Chirp3-HD-[A-Z][a-z]+$/;
/** Used when no voice is given: by script language. */
export const GOOGLE_DEFAULT_VOICES = { tr: 'tr-TR-Wavenet-C', en: 'en-US-Wavenet-D' } as const;
export const GOOGLE_DEFAULT_SPEED = 1.2;
/** Keeps a free quota safe: below the monthly free amount of WaveNet. Change it to your plan. */
export const GOOGLE_DEFAULT_MONTHLY_CHARS = 800_000;
const ENDPOINT = 'https://texttospeech.googleapis.com/v1/text:synthesize';
/** The API rejects longer input. */
const MAX_INPUT_BYTES = 5000;

/** "tr-TR-Wavenet-E@-3" → voice name + pitch (semitones, -20…20). The pitch makes another character out of one voice. */
export function parseGoogleVoice(v: string): { name: string; pitch: number } {
  const [name = '', p] = v.split('@');
  const pitch = p === undefined ? 0 : Number(p);
  if (!Number.isFinite(pitch) || pitch < -20 || pitch > 20) throw new Error(`Google voice pitch "${p}" is invalid (-20 to 20 semitones).`);
  return { name, pitch };
}

export interface GoogleOptions {
  /** Default: GOOGLE_API_KEY, then GOOGLE_TTS_API_KEY. */
  apiKey?: string;
  /** For tests. */
  fetchFn?: typeof fetch;
  /** Same text + voice + speed is not asked (or billed) twice. Default: <cache>/google-tts. */
  cacheDir?: string;
  /** Base speaking rate (Piper's baseSpeed idea). Default 1.2, which suits short videos. */
  baseSpeed?: number;
  /** Monthly characters that keep a free quota safe (see monthlyUnitLimit). Default 800 000. */
  monthlyLimit?: number;
  /** Price per million characters beyond the free quota, for budget estimates. Default 0: you stay inside the free quota. */
  usdPerMillionChars?: number;
  /** Accept any voice name (some cost more than the free ones). */
  allowAnyVoice?: boolean;
  /** Whether videos made with this voice may be published. Default true; check Google's terms for your use. */
  publishable?: boolean;
}

export class GoogleProvider implements TtsProvider {
  readonly id = 'google';
  readonly voiceId: string;
  readonly license = "Google Cloud Text-to-Speech: the output may be used under Google Cloud's terms; check them for your use";
  readonly publishable: boolean;
  readonly monthlyUnitLimit: number;
  private readonly apiKey: string;
  private readonly fetchFn: typeof fetch;
  private readonly cacheDir: string;
  private readonly baseSpeed: number;
  private readonly price: number;
  private readonly anyVoice: boolean;
  private readonly explicit: boolean;

  constructor(voiceId: string | null = null, o: GoogleOptions = {}) {
    const key = o.apiKey ?? process.env.GOOGLE_API_KEY ?? process.env.GOOGLE_TTS_API_KEY;
    if (!key) throw new Error('No Google API key. Set GOOGLE_API_KEY (or pass apiKey) with the Cloud Text-to-Speech API enabled.');
    this.apiKey = key;
    this.explicit = voiceId !== null;
    this.voiceId = voiceId ?? GOOGLE_DEFAULT_VOICES.tr;
    this.anyVoice = o.allowAnyVoice ?? false;
    if (voiceId !== null) this.check(parseGoogleVoice(voiceId));
    this.fetchFn = o.fetchFn ?? fetch;
    this.cacheDir = o.cacheDir ?? join(CACHE, 'google-tts');
    this.baseSpeed = o.baseSpeed ?? GOOGLE_DEFAULT_SPEED;
    this.monthlyUnitLimit = o.monthlyLimit ?? GOOGLE_DEFAULT_MONTHLY_CHARS;
    this.price = o.usdPerMillionChars ?? 0;
    this.publishable = o.publishable ?? true;
  }

  estimateUsd(chars: number): number {
    return (chars * this.price) / 1_000_000;
  }

  private check(v: { name: string; pitch: number }): void {
    if (this.anyVoice) return;
    if (CHIRP_VOICE.test(v.name)) {
      if (v.pitch !== 0) throw new Error(`Chirp 3 HD voices ("${v.name}") do not support pitch (@); remove it.`);
      return;
    }
    if (!FREE_VOICE.test(v.name)) throw new Error(`Google voice "${v.name}" is not allowed: only Standard, WaveNet and Chirp 3 HD are used by default (e.g. ${GOOGLE_DEFAULT_VOICES.en}). Pass allowAnyVoice to use others.`);
  }

  async synthesize(text: string, outWav: string, speed = 1, ctx: SynthContext = {}): Promise<SynthResult> {
    const voice = this.explicit ? this.voiceId : GOOGLE_DEFAULT_VOICES[ctx.lang ?? 'tr'];
    const v = parseGoogleVoice(voice);
    this.check(v);
    if (Buffer.byteLength(text) > MAX_INPUT_BYTES) throw new Error(`Google TTS input is longer than ${MAX_INPUT_BYTES} bytes; split the text.`);
    const rate = Math.min(4, Math.max(0.25, this.baseSpeed * speed));

    const cached = join(this.cacheDir, `${createHash('sha256').update(JSON.stringify([v.name, v.pitch, rate, text])).digest('hex').slice(0, 32)}.wav`);
    if (existsSync(cached)) {
      copyFileSync(cached, outWav);
      return { cached: true };
    }

    const res = await this.fetchFn(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: v.name.split('-').slice(0, 2).join('-'), name: v.name },
        audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000, speakingRate: rate, ...(v.pitch ? { pitch: v.pitch } : {}) },
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const body = (await res.json().catch(() => ({}))) as { audioContent?: string; error?: { status?: string; message?: string } };
    if (!res.ok || !body.audioContent) {
      const msg = (body.error?.message ?? `HTTP ${res.status}`).split(this.apiKey).join('***').slice(0, 300);
      throw new Error(`Google TTS error (${res.status}${body.error?.status ? ` ${body.error.status}` : ''}): ${msg}`);
    }
    const wav = Buffer.from(body.audioContent, 'base64');
    if (wav.toString('ascii', 0, 4) !== 'RIFF') throw new Error('Google TTS did not return audio in the expected WAV format.');
    writeFileSync(outWav, wav);
    mkdirSync(this.cacheDir, { recursive: true });
    writeFileSync(cached, wav);
    return {};
  }
}
