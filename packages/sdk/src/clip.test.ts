import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { VideoClipProvider } from '@ro/images';
import { Budget, BudgetExceededError, MemoryLedger, UnitLimitError } from './budget.js';
import { makeClip } from './clip.js';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(30, 1)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42')]);

function setup(usd = 5) {
  const root = mkdtempSync(join(tmpdir(), 'sib-clip-'));
  const image = join(root, 'a.png');
  writeFileSync(image, PNG);
  const budget = new Budget({ ledger: new MemoryLedger(), monthlyUsd: usd, now: () => new Date('2026-12-09T10:00:00Z') });
  return { root, image, budget, deps: (provider?: VideoClipProvider) => ({ cacheDir: join(root, 'cache'), budget, ...(provider ? { provider } : {}) }), done: () => rmSync(root, { recursive: true, force: true }) };
}
function maker(over: Partial<VideoClipProvider> = {}): VideoClipProvider & { calls: string[] } {
  const calls: string[] = [];
  return {
    id: 'fake-clip',
    cacheKey: 'v1',
    estimateUsd: () => 0.2,
    calls,
    async generate(o) {
      calls.push(o.prompt);
      writeFileSync(o.out, MP4);
      return { file: o.out, provider: 'fake-clip', license: 'test', aiGenerated: true, publishable: true, costUsd: 0.2, seconds: o.seconds ?? 5 };
    },
    ...over,
  };
}

test('makes a clip, writes it down, and answers the same request from the cache', async () => {
  const t = setup();
  try {
    const m = maker();
    const out = join(t.root, 'o', 'clip.mp4');
    const a = await makeClip({ image: t.image, prompt: ' She waves. ', out }, t.deps(m));
    assert.deepEqual(readFileSync(out), MP4);
    assert.equal(a.file, out);
    assert.equal(a.costUsd, 0.2);
    assert.equal((await t.budget.ledger.total('2026-12', 'fake-clip')).units, 1);
    const out2 = join(t.root, 'o2', 'again.mp4');
    const b = await makeClip({ image: t.image, prompt: 'She waves.', out: out2 }, t.deps(m));
    assert.equal(b.fromCache, true);
    assert.equal(b.costUsd, 0);
    assert.equal(m.calls.length, 1);
    assert.ok(existsSync(out2));
    await makeClip({ image: t.image, prompt: 'She waves.', out: out2, seconds: 10 }, t.deps(m)); // another length is another clip
    assert.equal(m.calls.length, 2);
  } finally {
    t.done();
  }
});

test('the budget stops a clip before it is paid for; a failed call is not written down', async () => {
  const t = setup(0.1);
  try {
    const m = maker();
    await assert.rejects(makeClip({ image: t.image, prompt: 'x', out: join(t.root, 'c.mp4') }, t.deps(m)), BudgetExceededError);
    assert.equal(m.calls.length, 0);

    const t2 = setup(5);
    try {
      const boom = maker({ generate: async () => { throw new Error('queue down'); } });
      await assert.rejects(makeClip({ image: t2.image, prompt: 'x', out: join(t2.root, 'c.mp4') }, t2.deps(boom)), /queue down/);
      assert.equal((await t2.budget.ledger.total('2026-12', 'fake-clip')).units, 0);
      const limited = maker({ monthlyUnitLimit: 1 });
      await makeClip({ image: t2.image, prompt: 'one', out: join(t2.root, 'd.mp4') }, t2.deps(limited));
      await assert.rejects(makeClip({ image: t2.image, prompt: 'two', out: join(t2.root, 'e.mp4') }, t2.deps(limited)), UnitLimitError);
    } finally {
      t2.done();
    }
  } finally {
    t.done();
  }
});

test('bad requests are rejected before anything is called', async () => {
  const t = setup();
  try {
    const m = maker();
    const ok = { image: t.image, prompt: 'x', out: join(t.root, 'c.mp4') };
    await assert.rejects(makeClip(ok, t.deps()), /needs a clip maker/);
    await assert.rejects(makeClip({ ...ok, out: join(t.root, 'c.mov') }, t.deps(m)), /\.mp4/);
    await assert.rejects(makeClip({ ...ok, prompt: '  ' }, t.deps(m)), /say what should move/);
    await assert.rejects(makeClip({ ...ok, image: join(t.root, 'none.png') }, t.deps(m)), /not found/);
    await assert.rejects(makeClip({ ...ok, seconds: 99 }, t.deps(m)), /at most 30/);
    assert.equal(m.calls.length, 0);
  } finally {
    t.done();
  }
});
