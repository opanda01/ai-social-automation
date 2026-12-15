import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FalClips } from './clips.js';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(40)]);
const Q = 'https://queue.fal.run/fal-ai/m/requests/abc';

type Call = { url: string; method?: string; headers?: Record<string, string>; body?: any };
function fake(handler: (c: Call) => { status?: number; json?: unknown; bytes?: Buffer }) {
  const calls: Call[] = [];
  const fn = (async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
    const c: Call = { url, method: init.method, headers: init.headers, body: init.body ? JSON.parse(init.body) : undefined };
    calls.push(c);
    const r = handler(c);
    return {
      ok: (r.status ?? 200) < 400,
      status: r.status ?? 200,
      json: async () => r.json,
      arrayBuffer: async () => r.bytes!.buffer.slice(r.bytes!.byteOffset, r.bytes!.byteOffset + r.bytes!.byteLength),
      headers: { get: () => String(r.bytes?.length ?? 0) },
    };
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const happy = (statuses: string[] = ['COMPLETED']) => {
  let i = 0;
  return (c: Call) => {
    if (c.method === 'POST') return { json: { status_url: `${Q}/status`, response_url: Q } };
    if (c.url === `${Q}/status`) return { json: { status: statuses[Math.min(i++, statuses.length - 1)] } };
    if (c.url === Q) return { json: { video: { url: 'https://v3.fal.media/files/x.mp4' } } };
    return { bytes: MP4 };
  };
};
const setup = () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-fal-'));
  const image = join(dir, 'a.png');
  writeFileSync(image, PNG);
  return { dir, image, out: join(dir, 'sub', 'clip.mp4'), done: () => rmSync(dir, { recursive: true, force: true }) };
};

test('submits the picture and motion prompt, waits through the queue, saves the MP4', async () => {
  const t = setup();
  try {
    const f = fake(happy(['IN_QUEUE', 'IN_PROGRESS', 'COMPLETED']));
    const c = new FalClips({ apiKey: 'KEY1', fetchFn: f.fn, pollMs: 0, usdPerClip: 0.21, style: 'Keep the style.' });
    const r = await c.generate({ image: t.image, prompt: 'She waves.', out: t.out, seconds: 5 });
    const post = f.calls[0]!;
    assert.equal(post.url, 'https://queue.fal.run/fal-ai/kling-video/v2.5-turbo/standard/image-to-video');
    assert.equal(post.headers!.authorization, 'Key KEY1');
    assert.equal(post.body.prompt, 'She waves. Keep the style.');
    assert.equal(post.body.duration, '5');
    assert.match(post.body.image_url, /^data:image\/png;base64,/);
    // the key goes to the queue, not to the file host
    assert.ok(f.calls.filter((x) => x.url.includes('fal.media')).every((x) => !x.headers));
    assert.deepEqual(readFileSync(t.out), MP4);
    assert.equal(existsSync(`${t.out}.job.json`), false);
    assert.equal(r.costUsd, 0.21);
    assert.equal(r.aiGenerated, true);
  } finally {
    t.done();
  }
});

test('a cut-off wait keeps the job; the next call resumes it without paying again', async () => {
  const t = setup();
  try {
    const f1 = fake(happy(['IN_PROGRESS']));
    const slow = new FalClips({ apiKey: 'k', fetchFn: f1.fn, pollMs: 0, waitMs: 1 });
    await assert.rejects(slow.generate({ image: t.image, prompt: 'x', out: t.out }), /still working.*not paid twice/);
    assert.ok(existsSync(`${t.out}.job.json`));
    const f2 = fake(happy());
    await new FalClips({ apiKey: 'k', fetchFn: f2.fn, pollMs: 0 }).generate({ image: t.image, prompt: 'x', out: t.out });
    assert.equal(f2.calls.filter((x) => x.method === 'POST').length, 0);
    assert.ok(existsSync(t.out));
  } finally {
    t.done();
  }
});

test('errors never contain the key; bad downloads are not saved; the key is never sent outside fal.ai', async () => {
  const t = setup();
  try {
    const bad = fake(() => ({ status: 401, json: { detail: 'key KEY1 is wrong' } }));
    await assert.rejects(new FalClips({ apiKey: 'KEY1', fetchFn: bad.fn }).generate({ image: t.image, prompt: 'x', out: t.out }), (e: Error) => /401/.test(e.message) && !e.message.includes('KEY1'));

    const notMp4 = fake((c) => (c.method === 'POST' || c.url.startsWith(Q) ? happy()(c) : { bytes: Buffer.from('<html>no</html>') }));
    await assert.rejects(new FalClips({ apiKey: 'k', fetchFn: notMp4.fn, pollMs: 0 }).generate({ image: t.image, prompt: 'x', out: t.out }), /not an MP4/);
    assert.equal(existsSync(t.out), false);

    const evil = fake(() => ({ json: { status_url: 'https://evil.example/status', response_url: 'https://evil.example/r' } }));
    await assert.rejects(new FalClips({ apiKey: 'k', fetchFn: evil.fn }).generate({ image: t.image, prompt: 'x', out: join(t.dir, 'evil.mp4') }), /outside fal\.ai/);
    assert.equal(evil.calls.length, 1); // only the submit; nothing was sent to evil.example
    assert.equal(existsSync(join(t.dir, 'evil.mp4.job.json')), false);

    const notPic = join(t.dir, 'b.png');
    writeFileSync(notPic, 'hello');
    await assert.rejects(new FalClips({ apiKey: 'k', fetchFn: bad.fn }).generate({ image: notPic, prompt: 'x', out: t.out }), /not a PNG/);
  } finally {
    t.done();
  }
});

test('settings: model path is checked, cache key follows the model, key comes from the environment names', () => {
  assert.throws(() => new FalClips({ apiKey: 'k', model: '../x?y' }), /model path/);
  assert.notEqual(new FalClips({ apiKey: 'k' }).cacheKey, new FalClips({ apiKey: 'k', model: 'fal-ai/other/model' }).cacheKey);
  const saved = { ...process.env };
  delete process.env.FAL_KEY;
  delete process.env.FAL_AI;
  try {
    assert.throws(() => new FalClips(), /No fal\.ai key.*FAL_KEY or FAL_AI/);
  } finally {
    Object.assign(process.env, saved);
  }
});
