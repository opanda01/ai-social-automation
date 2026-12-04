import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateLiar, solve, type Claim } from './liar.js';
import { rng } from './sequence-gen.js';

test('üretilen 1000 "kim yalan söylüyor" bulmacasının hepsi tek çözümlü', () => {
  const r = rng(1);
  const hashes = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    const p = generateLiar(r, i % 2 ? 4 : 3);
    const sols = solve(p.claims, 1);
    assert.equal(sols.length, 1, JSON.stringify(p.claims));
    assert.equal(sols[0]!.culprit, p.culprit);
    assert.deepEqual(sols[0]!.liars, [p.liar]);
    assert.equal(new Set(p.names).size, p.names.length, 'isimler farklı');
    assert.equal(p.reasoning.length, p.claims.length);
    assert.equal(p.reasoning.filter((l) => l.includes('Tutarlı')).length, 1);
    assert.ok(p.statements.every((s) => s.length <= 40), p.statements.join(' / '));
    hashes.add(p.hash);
  }
  assert.ok(hashes.size > 30, `çeşitlilik: ${hashes.size} farklı yapı`);
});

test('belirsiz ve çözümsüz bulmacalar reddedilir', () => {
  // Herkes "ben yapmadım" diyor ve 1 yalancı: yalancı = suçlu, 3 farklı çözüm → belirsiz
  const ambiguous: Claim[] = [{ type: 'ben-degil' }, { type: 'ben-degil' }, { type: 'ben-degil' }];
  assert.equal(solve(ambiguous).length, 3);
  // Ali "Can yaptı", Ayşe "Ali yalan söylüyor", Can "Ben yapmadım": Ali yalancıysa suçlu Ali de olabilir Ayşe de → 2 çözüm
  const twoWays: Claim[] = [{ type: 'yapti', who: 2 }, { type: 'yalanci', who: 0 }, { type: 'ben-degil' }];
  assert.equal(solve(twoWays).length, 2);
  // Ali ve Ayşe "Can yaptı", Can "Ali doğru söylüyor": tek yalancıyla hiçbir atama tutmaz → çözümsüz
  const none: Claim[] = [{ type: 'yapti', who: 2 }, { type: 'yapti', who: 2 }, { type: 'durust', who: 0 }];
  assert.equal(solve(none).length, 0);
  // Tek çözümlü: Ali "Ayşe yaptı", Ayşe "Ben yapmadım", Can "Ali doğru söylüyor" → suçlu ve yalancı Ayşe
  const known: Claim[] = [{ type: 'yapti', who: 1 }, { type: 'ben-degil' }, { type: 'durust', who: 0 }];
  const s = solve(known);
  assert.equal(s.length, 1);
  assert.deepEqual(s[0], { culprit: 1, liars: [1] });
});

test('aynı bulmacada iki kişi aynı cümleyi söylemez', () => {
  const r = rng(11);
  for (let i = 0; i < 500; i++) {
    const p = generateLiar(r, i % 2 ? 4 : 3);
    assert.equal(new Set(p.statements).size, p.statements.length, p.statements.join(' / '));
  }
});
