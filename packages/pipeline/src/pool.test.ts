import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { parsePoolFile } from './pool.js';

const ROOT = resolve(import.meta.dirname, '../../..');
const sample = () => JSON.parse(readFileSync(join(ROOT, 'niches/senaryolar/psikoloji/odysseus-ve-sirenler.json'), 'utf8'));
const READY = ['hikaye-anlatimi'];

test('havuz: örnek senaryo taslaktan senaryoya çevrilir, süreler kodla hesaplanır', () => {
  const p = parsePoolFile(sample(), READY);
  assert.deepEqual(p.issues, []);
  assert.equal(p.konu, 'Odysseus ve sirenler: kendini direğe bağlatmak');
  const total = p.script!.scenes.reduce((t, s) => t + s.durationSec, 0);
  assert.ok(total >= 30 && total <= 40, `süre ${total}`);
  assert.equal(p.script!.scenes[0]!.startSec, 0);
  assert.equal(p.script!.voice, undefined);
});

test('havuz: kontrol notu, hazır format ve tek içerik alanı zorunlu', () => {
  const noKontrol = sample();
  delete noKontrol.kontrol;
  assert.match(parsePoolFile(noKontrol, READY).issues.join(), /kontrol/);

  assert.match(parsePoolFile(sample(), ['geri-sayim']).issues.join(), /hazır bir format değil/);

  const both = { ...sample(), senaryo: {} };
  assert.match(parsePoolFile(both, READY).issues.join(), /tam olarak biri/);
});

test('havuz: format kuralı bozuk taslak sorunlarıyla reddedilir', () => {
  const longHook = sample();
  longHook.taslak.scenes[0].voiceover = 'Bu kanca cümlesi altı kelimeden çok daha uzun oldu';
  assert.match(parsePoolFile(longHook, READY).issues.join(), /Kanca \d+ kelime/);

  const noDoi = sample();
  noDoi.taslak.claims[1].kind = 'rivayet';
  noDoi.taslak.claims[1].sourceUrl = 'https://example.org/makale';
  assert.match(parsePoolFile(noDoi, READY).issues.join(), /doi\.org/);
});
