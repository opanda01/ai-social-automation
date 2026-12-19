import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BudgetExceededError, MemoryLedger, UnitLimitError, buildScript, createStudio, createVideo, registerVoice, voiceRouter, type ImageProvider, type TtsProvider } from './index.js';

test('puzzle scripts: same seed gives the same script, themes are applied', () => {
  const a = buildScript({ puzzle: 'liar', seed: 7, theme: 'ocean' });
  assert.deepEqual(a, buildScript({ puzzle: 'liar', seed: 7, theme: 'ocean' }));
  assert.equal(a.formatId, 'kim-yalan-soyluyor');
});

test('a step-by-step script from the samples is accepted as your own script', () => {
  const sample = JSON.parse(readFileSync(new URL('../../video/samples/en/steps.json', import.meta.url), 'utf8'));
  assert.equal(buildScript({ script: sample }).formatId, 'adim-adim');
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

test("the studio's default voice is used unless a video names its own", async () => {
  registerVoice('default-voice-test', () => ({ id: 'default-voice-test', voiceId: 'x', license: 'test', publishable: true, synthesize: async () => {} }));
  const studio = createStudio({ voice: 'default-voice-test', budget: { unitLimits: { 'default-voice-test': 1 }, ledger: new MemoryLedger() } });
  // no voice in the call: the studio's voice runs, so its limit stops it
  await assert.rejects(studio.createVideo({ puzzle: 'liar', out: 'never.mp4' }), UnitLimitError);
  // another voice named in the call wins (an unknown name proves the default was not used)
  await assert.rejects(studio.createVideo({ puzzle: 'liar', voice: 'not-registered', out: 'never.mp4' }), /not-registered|Unknown|unknown/);
});

const quiet = (id: string, extra: Partial<TtsProvider> = {}): TtsProvider => ({ id, voiceId: 'x', license: 'test', publishable: true, synthesize: async () => {}, ...extra });

test("a provider's own monthly limit applies even without a studio", async () => {
  registerVoice('own-limit-test', () => quiet('own-limit-test', { monthlyUnitLimit: 5 }));
  await assert.rejects(createVideo({ puzzle: 'liar', voice: 'own-limit-test', out: 'never.mp4' }), UnitLimitError);
});

test('the studio limit for a provider wins over its default', async () => {
  registerVoice('limit-wins-test', () => quiet('limit-wins-test', { monthlyUnitLimit: 5 }));
  const studio = createStudio({ budget: { unitLimits: { 'limit-wins-test': 3 }, ledger: new MemoryLedger() } });
  await assert.rejects(studio.createVideo({ puzzle: 'liar', voice: 'limit-wins-test', out: 'never.mp4' }), (e: UnitLimitError) => e.details.limit === 3);
});

test('a best-of-3 voice is planned as 3 paid calls per line', async () => {
  const wanted: number[] = [];
  registerVoice('plain-test', () => quiet('plain-test'));
  registerVoice('best3-test', () => quiet('best3-test', { calls: 3 }));
  const probe = async (voice: string) => {
    const studio = createStudio({ budget: { unitLimits: { [voice]: 1 }, ledger: new MemoryLedger() } });
    await studio.createVideo({ puzzle: 'liar', seed: 4, voice, out: 'never.mp4' }).catch((e: UnitLimitError) => wanted.push(e.details.wanted));
  };
  await probe('plain-test');
  await probe('best3-test');
  assert.equal(wanted[1], wanted[0]! * 3);
});

test('a router is checked against the limit of the provider that really voices the lines', async () => {
  const quota = quiet('quota-part');
  registerVoice('router-test', () => voiceRouter({ default: quota, speakers: { someone: quiet('other-part') } }));
  const studio = createStudio({ budget: { unitLimits: { 'quota-part': 1 }, ledger: new MemoryLedger() } });
  await assert.rejects(studio.createVideo({ puzzle: 'liar', voice: 'router-test', out: 'never.mp4' }), (e: UnitLimitError) => e.details.provider === 'quota-part');
});

test('a background picture that costs money is stopped by the budget before anything is made', async () => {
  let drawn = 0;
  const generate = { id: 'paid-pic', cacheKey: 'k', estimateUsd: () => 1, generate: async () => void drawn++ } as unknown as ImageProvider;
  const studio = createStudio({ images: { generate }, budget: { monthlyUsd: 0.5, ledger: new MemoryLedger() } });
  await assert.rejects(studio.createVideo({ puzzle: 'liar', background: { prompt: 'a cafe' }, out: 'never.mp4' }), BudgetExceededError);
  assert.equal(drawn, 0);
});

test('a prompt needs an image generator to be chosen; it is never picked for you', async () => {
  await assert.rejects(createVideo({ puzzle: 'liar', background: { prompt: 'a cafe' }, out: 'never.mp4' }), /needs an image generator/);
});
