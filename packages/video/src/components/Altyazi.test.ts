import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activePage, paginate, type Kelime } from './Altyazi.js';

const k = (word: string, startSec: number, endSec: number): Kelime => ({ word, startSec, endSec });

test('the tail of the previous sentence does not delay the next one', () => {
  const pages = paginate([k('Bir', 0, 0.4), k('iki', 0.4, 0.7), k('üç.', 0.7, 1.0), k('Dört', 1.1, 1.4), k('beş', 1.4, 1.7), k('altı.', 1.7, 2.0)]);
  assert.equal(pages.length, 2);
  assert.equal(activePage(pages, 0.5)![0]!.word, 'Bir');
  assert.equal(activePage(pages, 1.1)![0]!.word, 'Dört');
});

test('a page closes 0.25 s after its last word and does not open early', () => {
  const pages = paginate([k('Bir', 1, 1.4), k('iki', 1.4, 1.7), k('üç.', 1.7, 2.0)]);
  assert.equal(activePage(pages, 0.5), undefined);
  assert.ok(activePage(pages, 0.96));
  assert.ok(activePage(pages, 2.2));
  assert.equal(activePage(pages, 2.3), undefined);
});

test('a long sentence never leaves a single word alone on a page', () => {
  const words = 'Aslında asıl mesele zıt kutuplar değil birbirini tamamlayan benzerlikler çünkü uyum ortak değerlerle kurulur cabası.'
    .split(' ')
    .map((w, i) => k(w, i * 0.3, i * 0.3 + 0.28));
  const pages = paginate(words);
  assert.equal(pages.flat().length, words.length);
  for (const page of pages) {
    assert.ok(page.length >= 2 && page.length <= 8, page.map((w) => w.word).join(' '));
    assert.ok(page.map((w) => w.word).join(' ').length <= 30);
  }
});

test('a sentence end starts a new page', () => {
  const pages = paginate([k('Bu', 0, 0.2), k('çok', 0.2, 0.4), k('kısa.', 0.4, 0.7), k('Ve', 0.8, 1), k('bu', 1, 1.2), k('da.', 1.2, 1.5)]);
  assert.deepEqual(pages.map((p) => p.map((w) => w.word).join(' ')), ['Bu çok kısa.', 'Ve bu da.']);
});
