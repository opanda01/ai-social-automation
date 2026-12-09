import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FolderImages, OpenverseImages, PexelsImages } from './search.js';
import { pickBest, queryFallbacks } from './download.js';

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(30, 7)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(30, 9)]);

type Call = { url: string; headers: Record<string, string> };
/** A fake network: the JSON for the search address, picture bytes for everything else. */
function net(search: unknown, bytes: Buffer = JPG, searchStatus = 200) {
  const calls: Call[] = [];
  const fn = (async (url: URL | string, init: { headers?: Record<string, string> } = {}) => {
    const u = String(url);
    calls.push({ url: u, headers: init.headers ?? {} });
    if (/api\.openverse\.org|api\.pexels\.com/.test(u)) return { ok: searchStatus < 400, status: searchStatus, json: async () => search };
    return { ok: true, status: 200, headers: { get: () => String(bytes.length) }, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) };
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const tmp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-search-'));
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
};

test('openverse: asks for commercial, tall, safe pictures; picks a sharp one; returns the credit', async () => {
  const t = tmp();
  try {
    const n = net({
      results: [
        { url: 'https://x.test/small.jpg', width: 340, height: 500, license: 'by', license_version: '2.0', title: 'Small', creator: 'A' },
        { url: 'https://x.test/big.jpg', width: 1080, height: 1800, license: 'by', license_version: '2.0', title: 'Forest', creator: 'Ana', foreign_landing_url: 'https://flickr.test/1', attribution: '"Forest" by Ana is licensed under CC BY 2.0.' },
      ],
    });
    const r = await new OpenverseImages({ fetchFn: n.fn }).find('autumn forest', join(t.dir, 'a'), { aspect: '9:16' });
    const q = new URL(n.calls[0]!.url).searchParams;
    assert.equal(q.get('q'), 'autumn forest');
    assert.equal(q.get('license'), 'cc0,pdm,by');
    assert.equal(q.get('license_type'), 'commercial');
    assert.equal(q.get('aspect_ratio'), 'tall');
    assert.equal(q.get('mature'), 'false');
    assert.ok(n.calls[0]!.headers['user-agent']);
    assert.equal(n.calls[1]!.url, 'https://x.test/big.jpg');
    assert.equal(r.file, join(t.dir, 'a.jpg'));
    assert.equal(r.license, 'CC BY 2.0');
    assert.equal(r.attribution, '"Forest" by Ana is licensed under CC BY 2.0.');
    assert.equal(r.sourceUrl, 'https://flickr.test/1');
    assert.deepEqual([r.aiGenerated, r.publishable, r.costUsd, r.source], [false, true, 0, 'search']);
  } finally {
    t.done();
  }
});

test('openverse: public domain needs no credit; no result is a clear error', async () => {
  const t = tmp();
  try {
    const cc0 = await new OpenverseImages({ fetchFn: net({ results: [{ url: 'https://x.test/a.png', width: 900, height: 1600, license: 'cc0' }] }, PNG).fn }).find('sky', join(t.dir, 'b'));
    assert.equal(cc0.attribution, undefined);
    assert.equal(cc0.file, join(t.dir, 'b.png'));
    await assert.rejects(new OpenverseImages({ fetchFn: net({ results: [] }).fn }).find('zzz', join(t.dir, 'c')), /no picture for "zzz"/);
    await assert.rejects(new OpenverseImages({ fetchFn: net({}, JPG, 429).fn }).find('x', join(t.dir, 'c')), /HTTP 429/);
  } finally {
    t.done();
  }
});

test('a long phrase that finds nothing is shortened until something is found', async () => {
  const t = tmp();
  try {
    const asked: string[] = [];
    const fn = (async (url: URL | string) => {
      const u = new URL(String(url));
      if (u.hostname === 'api.openverse.org') {
        asked.push(u.searchParams.get('q')!);
        const hit = u.searchParams.get('q') === 'misty mountain';
        return { ok: true, status: 200, json: async () => ({ results: hit ? [{ url: 'https://x.test/a.jpg', width: 1000, height: 1800, license: 'cc0' }] : [] }) };
      }
      return { ok: true, status: 200, headers: { get: () => '10' }, arrayBuffer: async () => JPG.buffer.slice(JPG.byteOffset, JPG.byteOffset + JPG.length) };
    }) as unknown as typeof fetch;
    await new OpenverseImages({ fetchFn: fn }).find('misty mountain lake sunrise', join(t.dir, 'a'));
    assert.deepEqual(asked, ['misty mountain lake sunrise', 'misty mountain lake', 'misty mountain']); // stopped at the first hit
    asked.length = 0;
    await assert.rejects(new OpenverseImages({ fetchFn: net({ results: [] }).fn }).find('one two three four', join(t.dir, 'b')), /no picture for "one two three four"/);
    assert.deepEqual(queryFallbacks('a b c d e'), ['a b c d e', 'a b c', 'a b', 'a']);
    assert.deepEqual(queryFallbacks('forest'), ['forest']);
  } finally {
    t.done();
  }
});

test('downloads must be https pictures: html or http addresses are refused', async () => {
  const t = tmp();
  try {
    await assert.rejects(new OpenverseImages({ fetchFn: net({ results: [{ url: 'https://x.test/a.jpg', width: 900, height: 1600, license: 'cc0' }] }, Buffer.from('<html>login</html>')).fn }).find('x', join(t.dir, 'a')), /not a PNG, JPEG or WebP/);
    await assert.rejects(new OpenverseImages({ fetchFn: net({ results: [{ url: 'http://x.test/a.jpg', width: 900, height: 1600, license: 'cc0' }] }).fn }).find('x', join(t.dir, 'a')), /non-https/);
  } finally {
    t.done();
  }
});

test('pexels: key in the Authorization header, portrait, exact 1080x1920 crop, credit line', async () => {
  const t = tmp();
  try {
    const n = net({ photos: [{ width: 4000, height: 6000, url: 'https://pexels.test/p/1', photographer: 'Sam', src: { original: 'https://images.pexels.test/1.jpeg', large2x: 'https://images.pexels.test/1-l.jpeg' } }] });
    const r = await new PexelsImages({ apiKey: 'PKEY', fetchFn: n.fn }).find('cafe', join(t.dir, 'a'), { aspect: '9:16' });
    assert.equal(n.calls[0]!.headers.authorization, 'PKEY');
    assert.ok(!n.calls[0]!.url.includes('PKEY'));
    assert.equal(new URL(n.calls[0]!.url).searchParams.get('orientation'), 'portrait');
    assert.match(n.calls[1]!.url, /1\.jpeg\?auto=compress&cs=tinysrgb&fit=crop&h=1920&w=1080$/);
    assert.equal(r.attribution, 'Photo by Sam on Pexels');
    assert.match(r.license, /Pexels License/);
    const wide = net({ photos: [{ width: 6000, height: 4000, url: 'u', src: { original: 'https://images.pexels.test/2.jpeg', large2x: 'https://images.pexels.test/2-l.jpeg' } }] });
    await new PexelsImages({ apiKey: 'k', fetchFn: wide.fn }).find('sea', join(t.dir, 'b'), { aspect: '16:9' });
    assert.equal(wide.calls[1]!.url, 'https://images.pexels.test/2-l.jpeg');
  } finally {
    t.done();
  }
});

test('pexels: a missing key is a clear error before any call', () => {
  const saved = process.env.PEXELS_API_KEY;
  delete process.env.PEXELS_API_KEY;
  try {
    assert.throws(() => new PexelsImages(), /No Pexels key.*PEXELS_API_KEY/);
  } finally {
    if (saved !== undefined) process.env.PEXELS_API_KEY = saved;
  }
});

test('folder: file names are the search words; the same query always gives the same picture', async () => {
  const t = tmp();
  try {
    const dir = join(t.dir, 'mine');
    mkdirSync(dir);
    writeFileSync(join(dir, 'autumn-forest.jpg'), JPG);
    writeFileSync(join(dir, 'city-night.png'), PNG);
    writeFileSync(join(dir, 'notes.txt'), 'x');
    const f = new FolderImages({ dir, license: 'mine, shot 2026' });
    const a = await f.find('a quiet forest', join(t.dir, 'out1'));
    assert.deepEqual(readFileSync(a.file), JPG);
    assert.equal(a.license, 'mine, shot 2026');
    const b = await f.find('night', join(t.dir, 'out2'));
    assert.equal(b.file, join(t.dir, 'out2.png'));
    // nothing matches: still a stable choice
    const c1 = await f.find('unrelated words', join(t.dir, 'out3'));
    const c2 = await f.find('unrelated words', join(t.dir, 'out4'));
    assert.deepEqual(readFileSync(c1.file), readFileSync(c2.file));
    mkdirSync(join(t.dir, 'empty'));
    await assert.rejects(new FolderImages({ dir: join(t.dir, 'empty') }).find('x', join(t.dir, 'z')), /No pictures/);
  } finally {
    t.done();
  }
});

test('pickBest prefers sharp enough, then the closest shape', () => {
  const items = [
    { id: 'tiny-tall', width: 300, height: 533 },
    { id: 'big-wide', width: 3000, height: 2000 },
    { id: 'big-tall', width: 1200, height: 2100 },
  ];
  assert.equal(pickBest(items, '9:16')?.id, 'big-tall');
  assert.equal(pickBest(items, '16:9')?.id, 'big-wide');
  assert.equal(pickBest([], '9:16'), null);
  // relevance order is kept among pictures that are good enough
  const ranked = [{ id: 'first', width: 1100, height: 1900 }, { id: 'second', width: 1080, height: 1920 }];
  assert.equal(pickBest(ranked, '9:16')?.id, 'first');
});
