import assert from 'node:assert/strict';
import { test } from 'node:test';
import { numberToTurkish, toSpoken } from './normalize.js';

test('numbers are read as Turkish words', () => {
  for (const [n, words] of [
    [0, 'sıfır'],
    [36, 'otuz altı'],
    [100, 'yüz'],
    [1000, 'bin'],
    [1993, 'bin dokuz yüz doksan üç'],
    [3000, 'üç bin'],
    [1_250_000, 'bir milyon iki yüz elli bin'],
  ] as const)
    assert.equal(numberToTurkish(n), words);
});

test('suffixes, percent, decimals and thousands separators', () => {
  assert.equal(toSpoken("1993'te 36 öğrenci"), 'bin dokuz yüz doksan üçte otuz altı öğrenci');
  assert.equal(toSpoken('%40 arttı'), 'yüzde kırk arttı');
  assert.equal(toSpoken('3,5 saat'), 'üç virgül beş saat');
  assert.equal(toSpoken('12.500 kişi.'), 'on iki bin beş yüz kişi.');
});

test('times, dotted versions and codes with letters stay as written', () => {
  for (const text of ['saat 14:30 oldu', 'sürüm 1.5 çıktı', '3D film', 'B12 vitamini']) assert.equal(toSpoken(text), text);
});

test('English text is not touched', () => {
  assert.equal(toSpoken('In 1993, 36 students.', 'en'), 'In 1993, 36 students.');
});

test('pronunciations: whole words, any case, suffix after an apostrophe, longest entry first', async () => {
  const { applyPronunciations, toSpoken } = await import('./normalize.js');
  const map = { Girocard: 'jirokart', Goethe: 'göte', 'Goethe-Institut': 'göte ınstitut', NRW: 'en er ve' };
  assert.equal(applyPronunciations("Girocard'ı al, girocard iyi.", map), 'jirokartı al, jirokart iyi.');
  assert.equal(applyPronunciations('Goethe-Institut ve Goethe', map), 'göte ınstitut ve göte');
  assert.equal(applyPronunciations('NRWx ve xNRW', map), 'NRWx ve xNRW'); // not inside other words
  assert.equal(applyPronunciations('a.b (c)', { 'a.b': 'x' }), 'x (c)'); // regex characters are literal
  assert.equal(applyPronunciations('same', {}), 'same');
  assert.equal(toSpoken("Girocard'ta 3 kart", 'tr', map), "jirokartta üç kart");
});
