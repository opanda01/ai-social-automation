import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { ImageProvider, ImageResult, ImageSearch } from '@ro/images';
import { BudgetExceededError, MemoryLedger, UnitLimitError, Budget } from './budget.js';
import { resolveBackground } from './background.js';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(30, 1)]);

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'sib-bg-'));
  const budget = new Budget({ ledger: new MemoryLedger(), monthlyUsd: 1, now: () => new Date('2026-12-09T10:00:00Z') });
  const deps = { cacheDir: join(root, 'cache'), publicDir: join(root, 'public'), budget };
  return { root, deps, budget, done: () => rmSync(root, { recursive: true, force: true }) };
}

function generator(over: Partial<ImageProvider> = {}, result: Partial<ImageResult> = {}): ImageProvider & { calls: string[] } {
  const calls: string[] = [];
  return {
    id: 'fake-gen',
    cacheKey: 'v1',
    estimateUsd: (n) => n * 0.04,
    calls,
    async generate(prompt, base) {
      calls.push(prompt);
      writeFileSync(`${base}.png`, PNG);
      return { file: `${base}.png`, mime: 'image/png', source: 'generated', provider: 'fake-gen', license: 'test terms', aiGenerated: true, publishable: true, costUsd: 0.04, ...result };
    },
    ...over,
  } as ImageProvider & { calls: string[] };
}

test('your own file is copied where the templates read it', async () => {
  const t = setup();
  try {
    const mine = join(t.root, 'mine.png');
    writeFileSync(mine, PNG);
    const r = await resolveBackground({ file: mine, dim: 0.3 }, t.deps);
    assert.match(r.backdrop.src, /^backdrops\/[0-9a-f]{24}\.png$/);
    assert.equal(r.backdrop.dim, 0.3);
    assert.ok(existsSync(join(t.deps.publicDir, r.backdrop.src)));
    assert.deepEqual([r.image.source, r.image.aiGenerated, r.backdrop.aiGenerated], ['file', false, undefined]);
    assert.equal((await resolveBackground({ file: mine, aiGenerated: true }, t.deps)).backdrop.aiGenerated, true);
    assert.equal(r.backdrop.dim, 0.3);
    assert.equal((await resolveBackground({ file: mine }, t.deps)).backdrop.dim, 0.6);
  } finally {
    t.done();
  }
});

test('exactly one source, valid values, and a configured source are required', async () => {
  const t = setup();
  try {
    await assert.rejects(resolveBackground({}, t.deps), /exactly one/);
    await assert.rejects(resolveBackground({ prompt: 'a', query: 'b' }, t.deps), /exactly one/);
    await assert.rejects(resolveBackground({ prompt: 'a', dim: 2 }, t.deps), /between 0 and 0.9/);
    await assert.rejects(resolveBackground({ prompt: 'a cafe' }, t.deps), /needs an image generator/);
    await assert.rejects(resolveBackground({ query: 'cafe' }, t.deps), /needs an image search/);
    await assert.rejects(resolveBackground({ file: join(t.root, 'missing.png') }, t.deps), /not found/);
    await assert.rejects(resolveBackground({ prompt: '  ' }, { ...t.deps, generate: generator() }), /empty/);
  } finally {
    t.done();
  }
});

test('a generated picture is paid once, recorded, and answered from the cache afterwards', async () => {
  const t = setup();
  try {
    const gen = generator();
    const a = await resolveBackground({ prompt: 'a quiet cafe' }, { ...t.deps, generate: gen });
    assert.equal(gen.calls.length, 1);
    assert.deepEqual([a.image.aiGenerated, a.backdrop.aiGenerated, a.image.fromCache], [true, true, undefined]);
    assert.deepEqual(await t.budget.ledger.total('2026-12', 'fake-gen'), { usd: 0.04, units: 1 });
    const b = await resolveBackground({ prompt: 'a quiet cafe' }, { ...t.deps, generate: gen });
    assert.equal(gen.calls.length, 1); // not asked again
    assert.deepEqual([b.image.fromCache, b.image.costUsd], [true, 0]);
    assert.deepEqual(await t.budget.ledger.total('2026-12', 'fake-gen'), { usd: 0.04, units: 1 }); // not counted again
    assert.equal(a.backdrop.src, b.backdrop.src);
    await resolveBackground({ prompt: 'a different cafe' }, { ...t.deps, generate: gen });
    assert.equal(gen.calls.length, 2);
    // another model or style is another picture
    await resolveBackground({ prompt: 'a quiet cafe' }, { ...t.deps, generate: generator({ cacheKey: 'v2' }) });
  } finally {
    t.done();
  }
});

test('the budget stops a paid picture before it is asked for', async () => {
  const t = setup();
  try {
    const gen = generator({ estimateUsd: () => 5 });
    await assert.rejects(resolveBackground({ prompt: 'x' }, { ...t.deps, generate: gen }), BudgetExceededError);
    assert.equal(gen.calls.length, 0);
    const limited = generator({ monthlyUnitLimit: 1 });
    await resolveBackground({ prompt: 'one' }, { ...t.deps, generate: limited });
    await assert.rejects(resolveBackground({ prompt: 'two' }, { ...t.deps, generate: limited }), UnitLimitError);
  } finally {
    t.done();
  }
});

test('a failed call is not recorded and leaves nothing in the cache', async () => {
  const t = setup();
  try {
    const gen = generator({ generate: async () => { throw new Error('boom'); } });
    await assert.rejects(resolveBackground({ prompt: 'x' }, { ...t.deps, generate: gen }), /boom/);
    assert.deepEqual(await t.budget.ledger.total('2026-12'), { usd: 0, units: 0 });
  } finally {
    t.done();
  }
});

test('a search result carries its credit into the backdrop', async () => {
  const t = setup();
  try {
    const search: ImageSearch = {
      id: 'fake-search',
      cacheKey: 'k',
      async find(q, base) {
        writeFileSync(`${base}.png`, PNG);
        return { file: `${base}.png`, mime: 'image/png', source: 'search', provider: 'fake-search', license: 'CC BY 2.0', attribution: '"Forest" by Ana (CC BY 2.0)', aiGenerated: false, publishable: true, costUsd: 0 };
      },
    };
    const r = await resolveBackground({ query: 'forest' }, { ...t.deps, search });
    assert.equal(r.backdrop.credit, '"Forest" by Ana (CC BY 2.0)');
    assert.equal(r.backdrop.aiGenerated, undefined);
    assert.equal(JSON.parse(readFileSync(join(t.deps.cacheDir, readFileSyncName(t.deps.cacheDir)), 'utf8')).provider, 'fake-search');
  } finally {
    t.done();
  }
});

const readFileSyncName = (dir: string) => readdirSync(dir).find((f) => f.endsWith('.json'))!;
