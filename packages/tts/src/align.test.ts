import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alignWords } from './align.js';
import { toSpoken } from './normalize.js';

test('kısaltmalar okunuşa çevrilir, tırnaklar okunmaz', () => {
  assert.equal(toSpoken('Rivayete göre M.Ö. 336 · Korint.'), 'Rivayete göre milattan önce üç yüz otuz altı, Korint.');
  assert.equal(toSpoken('Dittmar ve ark. “Biraz çekil.”'), 'Dittmar ve arkadaşları Biraz çekil.');
  assert.equal(toSpoken('%10 beyin'), 'yüzde on beyin');
});

test('senaryo kelimeleri whisper kelimeleriyle eşleşir; zamanlar artan ve sınır içinde', () => {
  // Whisper bir kelimeyi yanlış yazmış ("diyojeni"), bir kelimeyi bölmüş ("güneşi" + "mi")
  const script = ['Diyojen\'i', 'görmeye', 'gelir.', '“Güneşimi', 'kesiyorsun.”'];
  const heard = [
    { word: 'diyojeni', start: 0.1, end: 0.6 },
    { word: 'görmeye', start: 0.6, end: 1.0 },
    { word: 'gelir', start: 1.0, end: 1.4 },
    { word: 'güneşi', start: 1.7, end: 2.0 },
    { word: 'mi', start: 2.0, end: 2.1 },
    { word: 'kesiyorsun', start: 2.1, end: 2.8 },
  ];
  const out = alignWords(script, heard, 3);
  assert.deepEqual(out.map((w) => w.word), script, 'altyazı senaryodaki yazımı gösterir');
  assert.equal(out[1]!.start, 0.6);
  assert.equal(out[4]!.end, 2.8);
  assert.ok(out.filter((w) => w.matched).length >= 4);
  for (let i = 1; i < out.length; i++) assert.ok(out[i]!.start >= out[i - 1]!.end - 1e-9, 'zamanlar sıralı');
  assert.ok(out.every((w) => w.end <= 3));
});

test('whisper hiçbir şey duymazsa zamanlar harf sayısına göre yayılır', () => {
  const out = alignWords(['bir', 'iki', 'üççç'], [], 2);
  assert.ok(out.every((w) => !w.matched));
  assert.ok(out[0]!.start >= 0 && out[2]!.end <= 2);
  assert.ok(out[2]!.end - out[2]!.start > out[0]!.end - out[0]!.start, 'uzun kelimeye daha çok süre');
});
