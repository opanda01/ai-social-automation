import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PUZZLE_THEMES, ThemeNameSchema } from './themes.js';

test('every theme defines the same colors; unknown names are rejected', () => {
  const keys = Object.keys(PUZZLE_THEMES.classic);
  for (const colors of Object.values(PUZZLE_THEMES)) {
    assert.deepEqual(Object.keys(colors), keys);
    for (const c of Object.values(colors)) assert.match(c, /^#[0-9A-F]{6}$/);
  }
  assert.equal(ThemeNameSchema.safeParse('toString').success, false);
});
