import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHAT_THEMES, PUZZLE_THEMES, STORY_THEMES, ThemeNameSchema, cssColors } from './themes.js';

const FAMILIES: Record<string, Record<string, string>>[] = [PUZZLE_THEMES, STORY_THEMES, CHAT_THEMES];

test('themes of a family define the same colors; names are unique', () => {
  const names = FAMILIES.flatMap((f) => Object.keys(f));
  assert.equal(new Set(names).size, names.length);
  for (const family of FAMILIES) {
    const keys = Object.keys(Object.values(family)[0]!);
    for (const colors of Object.values(family)) {
      assert.deepEqual(Object.keys(colors), keys);
      for (const c of Object.values(colors)) assert.match(c, /^#[0-9A-F]{6}$/);
    }
  }
  assert.equal(ThemeNameSchema.safeParse('toString').success, false);
});

test('a name from another family falls back to the default', () => {
  const chat = cssColors('c', CHAT_THEMES);
  assert.equal(chat.colors.bg, 'var(--ro-c-bg, #FFF4E8)');
  assert.deepEqual(chat.vars('ocean'), chat.vars('peach'));
  assert.equal(chat.vars('mint')['--ro-c-bg'], '#E9FBF3');
});
