import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { killSwitchOn, resetKillSwitchCache, setKillSwitch } from './killswitch.js';

const q = (value: string | null | Error) => ({
  query: async () => {
    if (value instanceof Error) throw value;
    return { rows: value === null ? [] : [{ value }] };
  },
});
const env = (v?: string) => ({ GLOBAL_PUBLISH_KILL_SWITCH: v }) as NodeJS.ProcessEnv;
beforeEach(() => resetKillSwitchCache());

test('.env on or database on → on', async () => {
  assert.equal(await killSwitchOn({ q: q('false'), env: env('true') }), true);
  resetKillSwitchCache();
  assert.equal(await killSwitchOn({ q: q('true'), env: env('false') }), true);
});

test('both off (or no record) → off', async () => {
  assert.equal(await killSwitchOn({ q: q('false'), env: env('false') }), false);
  resetKillSwitchCache();
  assert.equal(await killSwitchOn({ q: q(null), env: env(undefined) }), false);
});

test('database error → on, no throw, one warning', async () => {
  const warnings: string[] = [];
  const o = { q: q(new Error('no connection')), env: env('false'), warn: (m: string) => warnings.push(m), now: () => 1_000_000 };
  assert.equal(await killSwitchOn(o), true);
  assert.equal(await killSwitchOn({ ...o, now: () => 2_000_000 }), true);
  assert.equal(warnings.length, 1);
});

test('the database is not asked again within 5 seconds', async () => {
  let queries = 0;
  const counting = { query: async () => (queries++, { rows: [{ value: 'false' }] }) };
  let t = 10_000;
  const ask = () => killSwitchOn({ q: counting, env: env('false'), now: () => t });
  await ask();
  t += 4_000;
  await ask();
  assert.equal(queries, 1);
  t += 2_000;
  await ask();
  assert.equal(queries, 2);
});

test('writing the switch clears the cache', async () => {
  let value = 'false';
  const store = {
    query: async (_s: string, p?: unknown[]) => {
      if (p?.[1] !== undefined) value = String(p[1]);
      return { rows: [{ value }] };
    },
  };
  assert.equal(await killSwitchOn({ q: store, env: env('false') }), false);
  await setKillSwitch(true, store);
  assert.equal(await killSwitchOn({ q: store, env: env('false') }), true);
});
