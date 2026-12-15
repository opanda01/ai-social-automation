import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { GeminiDuoProvider } from './gemini-duo.js';

const RATE = 24000;
const pcm = Buffer.alloc(RATE * 2 * 3); // 3 s of silence is enough: the recogniser is faked
function fake(reply: () => { status?: number; body: unknown }) {
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  const fn = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const r = reply();
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body };
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const audio = () => ({ body: { candidates: [{ content: { parts: [{ inlineData: { mimeType: `audio/L16;rate=${RATE}`, data: pcm.toString('base64') } }] } }] } });
const hear = async () => [
  { word: 'hi', start: 0.1, end: 0.5 },
  { word: 'yes', start: 1.5, end: 1.9 },
  { word: 'ok', start: 2.2, end: 2.6 },
];
const lines = (dir: string) => [
  { text: 'hi', ctx: { speaker: 'ece', lang: 'en' as const }, out: join(dir, '1.wav') },
  { text: 'yes', ctx: { speaker: 'mert', lang: 'en' as const }, out: join(dir, '2.wav') },
  { text: 'ok', ctx: { speaker: 'ece', lang: 'en' as const }, out: join(dir, '3.wav') },
];
const cast = { ece: 'Leda', mert: 'Fenrir' };

test('one request for the whole conversation: transcript, both voices, key in a header; one WAV per line; repeat is cached', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-duo-'));
  try {
    const f = fake(audio);
    const p = new GeminiDuoProvider(cast, { apiKey: 'KEY1', fetchFn: f.fn, cacheDir: join(dir, 'c'), hear, style: 'A calm chat:' });
    assert.deepEqual(await p.synthesizeBatch(lines(dir)), {});
    assert.equal(f.calls.length, 1);
    assert.ok(!f.calls[0]!.url.includes('KEY1'));
    assert.equal(f.calls[0]!.headers['x-goog-api-key'], 'KEY1');
    assert.equal(f.calls[0]!.body.contents[0].parts[0].text, 'A calm chat:\nece: hi\nmert: yes\nece: ok');
    assert.deepEqual(f.calls[0]!.body.generationConfig.speechConfig.multiSpeakerVoiceConfig.speakerVoiceConfigs, [
      { speaker: 'ece', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Leda' } } },
      { speaker: 'mert', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Fenrir' } } },
    ]);
    for (const n of [1, 2, 3]) assert.ok(existsSync(join(dir, `${n}.wav`)));
    assert.deepEqual(await p.synthesizeBatch(lines(dir)), { cached: true });
    assert.equal(f.calls.length, 1);
    assert.equal(p.voiceId, 'Leda+Fenrir');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('mistakes are caught before a request is paid for', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-duo-'));
  try {
    const f = fake(audio);
    const p = new GeminiDuoProvider(cast, { apiKey: 'k', fetchFn: f.fn, cacheDir: join(dir, 'c'), hear });
    await assert.rejects(p.synthesizeBatch([{ text: 'x', ctx: { speaker: 'zed' }, out: join(dir, 'a.wav') }]), /"zed".*"ece" and "mert"/);
    await assert.rejects(p.synthesizeBatch([{ text: 'x', ctx: {}, out: join(dir, 'a.wav') }]), /nobody/);
    assert.equal(f.calls.length, 0);
    await assert.rejects(p.synthesize(), /whole conversation/);
    assert.throws(() => new GeminiDuoProvider({ a: 'Leda' }, { apiKey: 'k' }), /exactly two/);
    assert.throws(() => new GeminiDuoProvider({ a: 'Leda', A: 'Fenrir' }, { apiKey: 'k' }), /different ids/);
    assert.throws(() => new GeminiDuoProvider({ 'a:b': 'Leda', c: 'Fenrir' }, { apiKey: 'k' }), /Speaker id/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('API errors never contain the key', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-duo-'));
  try {
    const p = new GeminiDuoProvider(cast, { apiKey: 'KEY1', cacheDir: join(dir, 'c'), hear, fetchFn: fake(() => ({ status: 429, body: { error: { status: 'RESOURCE_EXHAUSTED', message: 'KEY1 over quota' } } })).fn });
    await assert.rejects(p.synthesizeBatch(lines(dir)), (e: Error) => /429 RESOURCE_EXHAUSTED/.test(e.message) && !e.message.includes('KEY1'));
    assert.equal(existsSync(join(dir, '1.wav')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
