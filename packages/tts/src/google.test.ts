import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { GoogleProvider, parseGoogleVoice } from './google.js';

const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(40)]);

function fakeFetch(reply: () => { status?: number; body: unknown }) {
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  const fn = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const r = reply();
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body };
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const ok = () => ({ body: { audioContent: WAV.toString('base64') } });

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'sib-google-'));
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('sends the key in a header, never in the URL, and writes the WAV', async () => {
  const t = tmp();
  try {
    const f = fakeFetch(ok);
    const g = new GoogleProvider('en-US-Wavenet-D', { apiKey: 'KEY123', fetchFn: f.fn, cacheDir: join(t.dir, 'c') });
    await g.synthesize('Hello there', join(t.dir, 'a.wav'), 1);
    assert.equal(f.calls.length, 1);
    assert.ok(!f.calls[0]!.url.includes('KEY123'));
    assert.equal(f.calls[0]!.headers['x-goog-api-key'], 'KEY123');
    assert.equal(f.calls[0]!.body.voice.languageCode, 'en-US');
    assert.equal(f.calls[0]!.body.audioConfig.speakingRate, 1.2); // default base speed
    assert.deepEqual(readFileSync(join(t.dir, 'a.wav')), WAV);
  } finally {
    t.done();
  }
});

test('the same line is not asked twice and is reported as cached', async () => {
  const t = tmp();
  try {
    const f = fakeFetch(ok);
    const g = new GoogleProvider(null, { apiKey: 'k', fetchFn: f.fn, cacheDir: join(t.dir, 'c') });
    assert.deepEqual(await g.synthesize('Merhaba', join(t.dir, 'a.wav'), 1), {});
    assert.deepEqual(await g.synthesize('Merhaba', join(t.dir, 'b.wav'), 1), { cached: true });
    assert.equal(f.calls.length, 1);
    await g.synthesize('Merhaba', join(t.dir, 'c.wav'), 1.1); // another speed is another file
    assert.equal(f.calls.length, 2);
  } finally {
    t.done();
  }
});

test('without a voice the language of the script picks one', async () => {
  const t = tmp();
  try {
    const f = fakeFetch(ok);
    const g = new GoogleProvider(null, { apiKey: 'k', fetchFn: f.fn, cacheDir: join(t.dir, 'c') });
    await g.synthesize('Hello', join(t.dir, 'a.wav'), 1, { lang: 'en' });
    await g.synthesize('Merhaba', join(t.dir, 'b.wav'), 1, { lang: 'tr' });
    assert.deepEqual(f.calls.map((c) => c.body.voice.name), ['en-US-Wavenet-D', 'tr-TR-Wavenet-C']);
  } finally {
    t.done();
  }
});

test('errors name the problem and never contain the key', async () => {
  const t = tmp();
  try {
    const f = fakeFetch(() => ({ status: 403, body: { error: { status: 'PERMISSION_DENIED', message: 'API KEY123 is not allowed' } } }));
    const g = new GoogleProvider(null, { apiKey: 'KEY123', fetchFn: f.fn, cacheDir: join(t.dir, 'c') });
    await assert.rejects(g.synthesize('x', join(t.dir, 'a.wav')), (e: Error) => /403 PERMISSION_DENIED/.test(e.message) && !e.message.includes('KEY123'));
  } finally {
    t.done();
  }
});

test('only free-quota voices are accepted unless allowed; pitch works except on Chirp', () => {
  assert.throws(() => new GoogleProvider('en-US-Studio-O', { apiKey: 'k' }), /not allowed/);
  assert.doesNotThrow(() => new GoogleProvider('en-US-Studio-O', { apiKey: 'k', allowAnyVoice: true }));
  assert.throws(() => new GoogleProvider('en-US-Chirp3-HD-Aoede@2', { apiKey: 'k' }), /pitch/);
  assert.deepEqual(parseGoogleVoice('tr-TR-Wavenet-E@-3'), { name: 'tr-TR-Wavenet-E', pitch: -3 });
  assert.throws(() => parseGoogleVoice('tr-TR-Wavenet-E@40'), /pitch/);
});

test('no key is an immediate, clear error; the estimate follows the price option', () => {
  const saved = [process.env.GOOGLE_API_KEY, process.env.GOOGLE_TTS_API_KEY];
  delete process.env.GOOGLE_API_KEY;
  delete process.env.GOOGLE_TTS_API_KEY;
  try {
    assert.throws(() => new GoogleProvider(), /No Google API key/);
  } finally {
    if (saved[0] !== undefined) process.env.GOOGLE_API_KEY = saved[0];
    if (saved[1] !== undefined) process.env.GOOGLE_TTS_API_KEY = saved[1];
  }
  assert.equal(new GoogleProvider(null, { apiKey: 'k' }).estimateUsd(1_000_000), 0);
  assert.equal(new GoogleProvider(null, { apiKey: 'k', usdPerMillionChars: 16 }).estimateUsd(500_000), 8);
});
