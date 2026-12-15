import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { CloudflareImages } from './cloudflare.js';

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]);

function fake(reply: () => { status?: number; body: unknown }) {
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  const fn = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const r = reply();
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body };
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const ok = (data = JPG) => ({ body: { result: { image: data.toString('base64') }, success: true } });
const opts = (fetchFn: typeof fetch) => ({ apiToken: 'TOK1', accountId: 'acc123', fetchFn });

test('asks FLUX with the token in a header and saves the file by its real bytes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-cf-'));
  try {
    const f = fake(() => ok());
    const c = new CloudflareImages({ ...opts(f.fn), style: 'flat colors' });
    const r = await c.generate('a quiet street', join(dir, 'sub', 'a'));
    assert.equal(f.calls[0]!.url, 'https://api.cloudflare.com/client/v4/accounts/acc123/ai/run/@cf/black-forest-labs/flux-1-schnell');
    assert.equal(f.calls[0]!.headers.authorization, 'Bearer TOK1');
    assert.deepEqual(f.calls[0]!.body, { prompt: 'a quiet street. flat colors', steps: 4 });
    assert.equal(r.file, join(dir, 'sub', 'a.jpg'));
    assert.deepEqual(readFileSync(r.file), JPG);
    assert.equal(r.aiGenerated, true);
    assert.equal(r.costUsd, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('errors never contain the token; junk bytes are not saved', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-cf-'));
  try {
    const bad = new CloudflareImages(opts(fake(() => ({ status: 401, body: { errors: [{ message: 'token TOK1 is invalid' }] } })).fn));
    await assert.rejects(bad.generate('x', join(dir, 'a')), (e: Error) => /401/.test(e.message) && !e.message.includes('TOK1'));
    const none = new CloudflareImages(opts(fake(() => ({ body: { result: {} } })).fn));
    await assert.rejects(none.generate('x', join(dir, 'a')), /no image/);
    const junk = new CloudflareImages(opts(fake(() => ok(Buffer.from('<html>no</html>'))).fn));
    await assert.rejects(junk.generate('x', join(dir, 'a')), /not a PNG, JPEG or WebP/);
    assert.equal(existsSync(join(dir, 'a.jpg')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('settings: steps are clamped, the cache key follows model, steps and style; ids are checked', () => {
  const a = new CloudflareImages({ apiToken: 't', accountId: 'abc', steps: 99, model: '@cf/m', style: 's' });
  assert.equal(a.cacheKey, '@cf/m|8|s');
  assert.notEqual(new CloudflareImages({ apiToken: 't', accountId: 'abc' }).cacheKey, a.cacheKey);
  assert.throws(() => new CloudflareImages({ apiToken: 't', accountId: '../x' }), /account id/);
  const saved = { ...process.env };
  delete process.env.CLOUDFLARE_API_TOKEN;
  try {
    assert.throws(() => new CloudflareImages({ accountId: 'abc' }), /No Cloudflare key.*CLOUDFLARE_API_TOKEN/);
  } finally {
    Object.assign(process.env, saved);
  }
});
