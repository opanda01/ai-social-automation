import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Budget, BudgetExceededError, FileLedger, MemoryLedger, UnitLimitError, monthKey } from './budget.js';

const at = (iso: string) => () => new Date(iso);

test('the month follows the chosen time zone', () => {
  const t = new Date('2026-12-31T22:30:00Z');
  assert.equal(monthKey(t), '2026-12');
  assert.equal(monthKey(t, 'Europe/Istanbul'), '2027-01'); // already January there (UTC+3)
});

test('free calls always pass; paid calls stop before the limit is passed', async () => {
  const b = new Budget({ ledger: new MemoryLedger(), monthlyUsd: 1, now: at('2026-12-09T10:00:00Z') });
  await b.check({ provider: 'local', unit: 'chars', units: 5000, estimateUsd: 0 });
  await b.record({ provider: 'img', unit: 'images', units: 1, usd: 0.6 });
  await assert.rejects(b.check({ provider: 'img', unit: 'images', units: 1, estimateUsd: 0.5 }), BudgetExceededError);
  await b.check({ provider: 'img', unit: 'images', units: 1, estimateUsd: 0.4 }); // exactly at the limit is fine
});

test('spending is counted per month', async () => {
  const ledger = new MemoryLedger();
  const dec = new Budget({ ledger, monthlyUsd: 1, now: at('2026-12-09T10:00:00Z') });
  await dec.record({ provider: 'img', unit: 'images', units: 1, usd: 1 });
  const jan = new Budget({ ledger, monthlyUsd: 1, now: at('2027-01-02T10:00:00Z') });
  await jan.check({ provider: 'img', unit: 'images', units: 1, estimateUsd: 0.9 });
});

test('unit limits protect a free quota, per provider', async () => {
  const b = new Budget({ ledger: new MemoryLedger(), unitLimits: { 'google-tts': 100 }, now: at('2026-12-09T10:00:00Z') });
  await b.check({ provider: 'google-tts', unit: 'chars', units: 60, estimateUsd: 0 });
  await b.record({ provider: 'google-tts', unit: 'chars', units: 60, usd: 0 });
  await assert.rejects(b.check({ provider: 'google-tts', unit: 'chars', units: 50, estimateUsd: 0 }), UnitLimitError);
  await b.check({ provider: 'other', unit: 'chars', units: 5000, estimateUsd: 0 }); // other providers are not limited
});

test('the 80% warning comes once per month', async () => {
  const warnings: string[] = [];
  const b = new Budget({ ledger: new MemoryLedger(), monthlyUsd: 10, onWarning: (m) => warnings.push(m), now: at('2026-12-09T10:00:00Z') });
  await b.check({ provider: 'img', unit: 'images', units: 1, estimateUsd: 5 });
  assert.equal(warnings.length, 0);
  await b.record({ provider: 'img', unit: 'images', units: 1, usd: 5 });
  await b.check({ provider: 'img', unit: 'images', units: 1, estimateUsd: 3.5 });
  await b.check({ provider: 'img', unit: 'images', units: 1, estimateUsd: 3.6 });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0]!, /8\d%/);
});

test('the file ledger survives a restart, and a broken file stops the call', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-ledger-'));
  try {
    const file = join(dir, 'sub', 'usage.json');
    await new FileLedger(file).record('2026-12', { provider: 'img', unit: 'images', units: 2, usd: 0.1 });
    assert.deepEqual(await new FileLedger(file).total('2026-12'), { usd: 0.1, units: 2 });
    assert.equal(await new FileLedger(file).once('k'), true);
    assert.equal(await new FileLedger(file).once('k'), false);
    writeFileSync(file, '{ nope');
    await assert.rejects(new FileLedger(file).total('2026-12'), /could not be read/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
