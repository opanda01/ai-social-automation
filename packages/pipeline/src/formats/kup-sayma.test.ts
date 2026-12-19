import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generatePuzzleScript } from '../puzzles/generate.js';
import { rng } from '../puzzles/sequence-gen.js';
import { ScriptSchema } from '../script.js';
import { buildCubesScript, columns, generateHeights, heightsHash, heightsIssues, total } from './kup-sayma.js';

const SAMPLE = [[4, 3, 2, 1], [3, 3, 1, 1], [2, 1, 1, 0], [1, 1, 0, 0]];

test('the sample grid is valid; its total and counting order are right', () => {
  assert.deepEqual(heightsIssues(SAMPLE), []);
  assert.equal(total(SAMPLE), 24);
  assert.deepEqual(columns(SAMPLE)[0], { r: 0, c: 0, h: 4 });
  assert.equal(columns(SAMPLE).length, 13); // the zero squares are skipped
});

test('grids that would hide a column top, or are not square, are rejected', () => {
  assert.match(heightsIssues([[1, 2, 1], [1, 1, 1], [1, 1, 1]]).join(), /left/);
  assert.match(heightsIssues([[1, 1, 1], [2, 1, 1], [1, 1, 1]]).join(), /behind/);
  assert.match(heightsIssues([[3, 3, 3], [3, 3, 3]]).join(), /3 to 5|square/);
  assert.match(heightsIssues([[6, 3, 3], [3, 3, 3], [3, 3, 3]]).join(), /0 to 5/);
});

test('generated grids are valid puzzles, repeatable by seed, and differ between seeds', () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const h = generateHeights(rng(seed));
    assert.deepEqual(heightsIssues(h), [], String(seed));
    assert.ok(total(h) >= 12, `seed ${seed}: ${total(h)}`);
    seen.add(heightsHash(h));
  }
  assert.ok(seen.size > 20, `only ${seen.size} different grids in 40 seeds`);
  assert.deepEqual(generateHeights(rng(5)), generateHeights(rng(5)));
});

test('the script is valid (20-40 s, hook within 2.5 s), in both languages, and the generator entry point finds it', () => {
  for (const lang of ['tr', 'en'] as const) {
    const s = buildCubesScript(SAMPLE, lang);
    assert.doesNotThrow(() => ScriptSchema.parse(s));
    assert.deepEqual(s.scenes.map((x) => x.component), ['cubes-hook', 'cubes-think', 'cubes-reveal', 'cubes-count', 'cubes-answer']);
  }
  const made = generatePuzzleScript('kup-sayma', 3, new Set(), 'en');
  assert.equal(made.script.formatId, 'kup-sayma');
  assert.equal(made.hashes.length, 1);
  assert.throws(() => buildCubesScript([[1, 2, 1], [1, 1, 1], [1, 1, 1]]), /left/);
});
