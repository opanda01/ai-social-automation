import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rng } from './sequence-gen.js';
import { generateFruit, generateMatch, matchSolutions } from './visual-gen.js';

test('fruit equation: the lines determine every value and the answer follows operator precedence', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const p = generateFruit(rng(seed));
    const v = (m: keyof typeof p.degerler) => p.degerler[m]!;
    for (const line of p.satirlar) assert.equal(line.meyveler.reduce((t, m) => t + v(m), 0), line.toplam);
    const [x, y, z] = p.soru.meyveler.map(v) as [number, number, number];
    assert.equal(Number(p.answer), p.soru.islemler[0] === '×' ? x * y + z : x + y * z);
  }
});

test('matchstick puzzle: wrong before, exactly one one-stick solution, never repeated', () => {
  assert.deepEqual(matchSolutions('5+7=2'), ['9-7=2']);
  const seen = new Set<string>();
  for (let seed = 1; seed <= 50; seed++) {
    const p = generateMatch(rng(seed), seen);
    assert.ok(!seen.has(p.hash));
    seen.add(p.hash);
    assert.deepEqual(matchSolutions(p.once), [p.sonra]);
  }
});
