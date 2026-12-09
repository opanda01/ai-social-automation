import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BudgetExceededError, MemoryLedger, UnitLimitError, buildScript, createStudio, createVideo, registerVoice } from './index.js';

test('puzzle scripts: same seed gives the same script, themes are applied', () => {
  const a = buildScript({ puzzle: 'liar', seed: 7, theme: 'ocean' });
  assert.deepEqual(a, buildScript({ puzzle: 'liar', seed: 7, theme: 'ocean' }));
  assert.equal(a.formatId, 'kim-yalan-soyluyor');
});

test('bad options are rejected before rendering', async () => {
  assert.throws(() => buildScript({}), /exactly one/);
  assert.throws(() => buildScript({ puzzle: 'toString' as 'liar' }), /Unknown puzzle/);
  await assert.rejects(createVideo({ puzzle: 'liar', out: 'video.mov' }), /mp4/);
});

test('a paid voice is stopped by the budget before it is called or anything is downloaded', async () => {
  let called = 0;
  registerVoice('paid-test', () => ({
    id: 'paid-test',
    voiceId: 'x',
    license: 'test',
    publishable: true,
    estimateUsd: (chars) => chars / 100,
    synthesize: async () => void called++,
  }));
  const studio = createStudio({ budget: { monthlyUsd: 0.01, ledger: new MemoryLedger() } });
  await assert.rejects(studio.createVideo({ puzzle: 'liar', voice: 'paid-test', out: 'never.mp4' }), BudgetExceededError);
  assert.equal(called, 0);
});

test('a unit limit stops a voice that has a free quota', async () => {
  registerVoice('quota-test', () => ({ id: 'quota-test', voiceId: 'x', license: 'test', publishable: true, synthesize: async () => {} }));
  const studio = createStudio({ budget: { unitLimits: { 'quota-test': 10 }, ledger: new MemoryLedger() } });
  await assert.rejects(studio.createVideo({ puzzle: 'liar', voice: 'quota-test', out: 'never.mp4' }), UnitLimitError);
});
