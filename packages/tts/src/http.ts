import { writeFile } from 'node:fs/promises';
import type { TtsProvider } from './providers.js';

/**
 * Generic TTS service: POST {text, voice, speed} to TTS_URL, answer is a WAV file.
 * TTS_API_KEY is sent as a Bearer token. TTS_PUBLISHABLE=true states that the license allows publishing.
 */
export class HttpProvider implements TtsProvider {
  readonly id = 'http';
  readonly license: string;
  readonly publishable: boolean;

  constructor(
    readonly voiceId = 'default',
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {
    this.publishable = env.TTS_PUBLISHABLE === 'true';
    this.license = this.publishable ? 'Your TTS service (you confirmed publishing is allowed)' : 'Your TTS service (publishing not confirmed)';
  }

  async synthesize(text: string, outWav: string, speed = 1): Promise<void> {
    if (!this.env.TTS_URL) throw new Error('TTS_URL is not set. Run: npm run setup');
    const res = await fetch(this.env.TTS_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(this.env.TTS_API_KEY ? { authorization: `Bearer ${this.env.TTS_API_KEY}` } : {}),
      },
      body: JSON.stringify({ text, voice: this.voiceId, speed }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`TTS failed: HTTP ${res.status}`);
    const audio = Buffer.from(await res.arrayBuffer());
    if (audio.toString('ascii', 0, 4) !== 'RIFF') throw new Error('TTS did not return a WAV file');
    await writeFile(outWav, audio);
  }
}
