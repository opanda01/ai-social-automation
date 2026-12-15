import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { GeminiTtsProvider, pcmToWav } from './gemini.js';

const PCM = Buffer.alloc(4800, 1); // 0.1 s at 24 kHz
function fake(reply: () => { status?: number; body: unknown }) {
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  const fn = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const r = reply();
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body };
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const audio = () => ({ body: { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: PCM.toString('base64') } }] } }] } });
const tmp = () => mkdtempSync(join(tmpdir(), 'sib-gtts-'));

test('pcmToWav writes a valid header', () => {
  const w = pcmToWav(PCM);
  assert.equal(w.toString('ascii', 0, 4), 'RIFF');
  assert.equal(w.toString('ascii', 8, 12), 'WAVE');
  assert.equal(w.readUInt32LE(24), 24000);
  assert.equal(w.readUInt32LE(40), PCM.length);
  assert.equal(w.length, 44 + PCM.length);
});

test('asks for audio with the voice, key in a header; saves a WAV; a repeat is answered from the cache', async () => {
  const dir = tmp();
  try {
    const f = fake(audio);
    const p = new GeminiTtsProvider('Leda', { apiKey: 'KEY1', fetchFn: f.fn, cacheDir: join(dir, 'c'), style: 'Say calmly:' });
    const out = join(dir, 'a.wav');
    assert.deepEqual(await p.synthesize('hello', out), {});
    assert.ok(!f.calls[0]!.url.includes('KEY1'));
    assert.equal(f.calls[0]!.headers['x-goog-api-key'], 'KEY1');
    assert.match(f.calls[0]!.url, /:generateContent$/);
    assert.equal(f.calls[0]!.body.contents[0].parts[0].text, 'Say calmly: hello');
    assert.equal(f.calls[0]!.body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Leda');
    assert.equal(readFileSync(out).toString('ascii', 0, 4), 'RIFF');
    const again = join(dir, 'b.wav');
    assert.deepEqual(await p.synthesize('hello', again), { cached: true });
    assert.equal(f.calls.length, 1);
    assert.equal(existsSync(again), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('errors are clear and never contain the key', async () => {
  const dir = tmp();
  try {
    const o = (r: () => { status?: number; body: unknown }) => ({ apiKey: 'KEY1', cacheDir: join(dir, 'c'), fetchFn: fake(r).fn });
    await assert.rejects(new GeminiTtsProvider(null, o(() => ({ status: 403, body: { error: { status: 'PERMISSION_DENIED', message: 'KEY1 cannot use it' } } }))).synthesize('x', join(dir, 'a.wav')), (e: Error) => /403 PERMISSION_DENIED/.test(e.message) && !e.message.includes('KEY1'));
    await assert.rejects(new GeminiTtsProvider(null, o(() => ({ body: { promptFeedback: { blockReason: 'SAFETY' } } }))).synthesize('x', join(dir, 'a.wav')), /refused the text \(SAFETY\)/);
    await assert.rejects(new GeminiTtsProvider(null, o(() => ({ body: { candidates: [{ finishReason: 'OTHER' }] } }))).synthesize('x', join(dir, 'a.wav')), /no audio \(OTHER\)/);
    assert.equal(existsSync(join(dir, 'a.wav')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('settings: default voice, bad voice names, missing key, price estimate', () => {
  assert.equal(new GeminiTtsProvider(null, { apiKey: 'k' }).voiceId, 'Charon');
  assert.throws(() => new GeminiTtsProvider('../x', { apiKey: 'k' }), /not a voice name/);
  const saved = { ...process.env };
  delete process.env.GOOGLE_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    assert.throws(() => new GeminiTtsProvider(), /No Google key/);
  } finally {
    Object.assign(process.env, saved);
  }
  assert.equal(new GeminiTtsProvider(null, { apiKey: 'k', usdPerMillionChars: 10 }).estimateUsd(500_000), 5);
});
