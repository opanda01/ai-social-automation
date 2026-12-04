import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { generatePuzzleScript } from './puzzles/generate.js';
import { FORMATS, formatDefinition, readyFormats } from './registry.js';

const VIDEO = resolve(import.meta.dirname, '../../video');

test('every registered format has a composition and a music file', () => {
  const root = readFileSync(join(VIDEO, 'src/Root.tsx'), 'utf8');
  for (const [id, def] of Object.entries(FORMATS)) {
    assert.ok(root.includes(`id="${def.composition}"`), `${id}: composition ${def.composition}`);
    assert.ok(existsSync(join(VIDEO, 'public', def.music)), `${id}: ${def.music}`);
  }
});

test('every code format has a generator', () => {
  for (const [id, def] of Object.entries(FORMATS)) {
    if (def.code) assert.equal(generatePuzzleScript(id, 1, new Set()).script.formatId, id);
  }
});

test('any niche can use a registered format; unknown ids are skipped or rejected', () => {
  assert.deepEqual(readyFormats({ formats: [{ id: 'yok' }, { id: 'geri-sayim' }, { id: 'toString' }] }), ['geri-sayim']);
  assert.throws(() => formatDefinition('toString'), /not registered/);
});
