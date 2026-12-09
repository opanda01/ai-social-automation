import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { GeminiImages } from './gemini.js';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);

function fake(reply: () => { status?: number; body: unknown }) {
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  const fn = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const r = reply();
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body };
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const image = (data = PNG) => ({ body: { candidates: [{ content: { parts: [{ text: 'here' }, { inlineData: { mimeType: 'image/jpeg', data: data.toString('base64') } }] } }] } });
const tmp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-img-'));
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
};

test('asks for an image, key in a header, and saves it with the extension of the real bytes', async () => {
  const t = tmp();
  try {
    const f = fake(() => image());
    const g = new GeminiImages({ apiKey: 'KEY1', fetchFn: f.fn });
    const r = await g.generate('a quiet cafe', join(t.dir, 'sub', 'a'), { aspect: '9:16' });
    assert.ok(!f.calls[0]!.url.includes('KEY1'));
    assert.equal(f.calls[0]!.headers['x-goog-api-key'], 'KEY1');
    assert.match(f.calls[0]!.url, /gemini-2\.5-flash-image:generateContent$/);
    assert.deepEqual(f.calls[0]!.body.generationConfig, { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '9:16' } });
    assert.match(f.calls[0]!.body.contents[0].parts[0].text, /^a quiet cafe\. .*no text/);
    // the server said jpeg, the bytes are PNG: the file is .png
    assert.equal(r.file, join(t.dir, 'sub', 'a.png'));
    assert.equal(r.mime, 'image/png');
    assert.deepEqual(readFileSync(r.file), PNG);
    assert.equal(r.aiGenerated, true);
    assert.equal(r.source, 'generated');
    assert.equal(r.costUsd, 0.039);
  } finally {
    t.done();
  }
});

test('errors are clear and never contain the key', async () => {
  const t = tmp();
  try {
    const bad = new GeminiImages({ apiKey: 'KEY1', fetchFn: fake(() => ({ status: 403, body: { error: { status: 'PERMISSION_DENIED', message: 'key KEY1 cannot use this model' } } })).fn });
    await assert.rejects(bad.generate('x', join(t.dir, 'a')), (e: Error) => /403 PERMISSION_DENIED/.test(e.message) && !e.message.includes('KEY1'));
    const blocked = new GeminiImages({ apiKey: 'k', fetchFn: fake(() => ({ body: { promptFeedback: { blockReason: 'SAFETY' } } })).fn });
    await assert.rejects(blocked.generate('x', join(t.dir, 'a')), /refused the prompt \(SAFETY\)/);
    const none = new GeminiImages({ apiKey: 'k', fetchFn: fake(() => ({ body: { candidates: [{ finishReason: 'IMAGE_OTHER', content: { parts: [{ text: 'I cannot' }] } }] } })).fn });
    await assert.rejects(none.generate('x', join(t.dir, 'a')), /no image \(IMAGE_OTHER\): I cannot/);
    const junk = new GeminiImages({ apiKey: 'k', fetchFn: fake(() => image(Buffer.from('<html>not an image</html>'))).fn });
    await assert.rejects(junk.generate('x', join(t.dir, 'a')), /not a PNG, JPEG or WebP/);
    assert.equal(existsSync(join(t.dir, 'a.png')), false);
  } finally {
    t.done();
  }
});

test('model, style and price can be set; the cache key follows model and style', () => {
  const a = new GeminiImages({ apiKey: 'k', model: 'my-model', style: 'watercolor', usdPerImage: 0.1, monthlyLimit: 5 });
  assert.equal(a.estimateUsd(3), 0.30000000000000004);
  assert.equal(a.monthlyUnitLimit, 5);
  assert.equal(a.cacheKey, 'my-model|watercolor');
  assert.notEqual(new GeminiImages({ apiKey: 'k' }).cacheKey, a.cacheKey);
});

test('no key is an immediate, clear error', () => {
  const saved = [process.env.GOOGLE_API_KEY, process.env.GEMINI_API_KEY];
  delete process.env.GOOGLE_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    assert.throws(() => new GeminiImages(), /No Google key.*GOOGLE_API_KEY or GEMINI_API_KEY/);
  } finally {
    if (saved[0] !== undefined) process.env.GOOGLE_API_KEY = saved[0];
    if (saved[1] !== undefined) process.env.GEMINI_API_KEY = saved[1];
  }
});
