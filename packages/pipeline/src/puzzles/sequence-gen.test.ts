import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateSequence, rng, type Difficulty } from './sequence-gen.js';
import { verifySequence } from './sequence.js';

const LEVELS: Difficulty[] = ['kolay', 'orta', 'zor'];

test('üretilen 1000 dizinin hepsi çözücüden tek cevapla geçer ve ekrana sığar', () => {
  const r = rng(42);
  const families = new Map<string, number>();
  for (let i = 0; i < 1000; i++) {
    const d = LEVELS[i % 3]!;
    const p = generateSequence(d, r);
    const v = verifySequence(p.items, p.answer);
    assert.ok(v.ok, `${p.items.join(',')} → ${p.answer}: ${v.reason}`);
    assert.equal(p.steps.length, p.items.length - 1);
    assert.ok(p.items.length >= 5 && p.items.length <= 7);
    assert.ok(p.explanation.length <= 70, p.explanation);
    assert.ok([...p.items.slice(0, -1), p.answer].every((x) => x.length <= 3), 'en çok 3 haneli');
    families.set(`${d}/${p.family}`, (families.get(`${d}/${p.family}`) ?? 0) + 1);
  }
  // Her zorlukta birden çok aile gerçekten çıkıyor
  for (const d of LEVELS) assert.ok([...families.keys()].filter((k) => k.startsWith(d)).length >= 2, `${d}: ${[...families.keys()]}`);
});

test('aynı tohum aynı bulmacayı verir; görülen hash tekrar üretilmez', () => {
  const a = generateSequence('orta', rng(7));
  const b = generateSequence('orta', rng(7));
  assert.deepEqual(a, b);
  const c = generateSequence('orta', rng(7), new Set([a.hash]));
  assert.notEqual(c.hash, a.hash);
});

test('belirsiz dizi gerçekten reddedilir (1,2,4,?: hem 8 hem 7 olabilir)', () => {
  assert.equal(verifySequence(['1', '2', '4', '?'], '8').ok, false);
  // 2,4,8,16 hem geometrik hem "farklar geometrik": ikisi de 32 der → tek cevap, kabul
  assert.equal(verifySequence(['2', '4', '8', '16', '?'], '32').ok, true);
});
