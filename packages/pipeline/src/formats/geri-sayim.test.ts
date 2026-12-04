import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ScriptSchema } from '../script.js';
import { generatePuzzleScript } from '../puzzles/generate.js';
import { speakMath } from './geri-sayim.js';

test('Geri Sayım senaryosu şemaya uyar, 20-40 sn, kanca ≤ 2,5 sn; kalıplarda uydurma oran/IQ yok', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { script, hashes } = generatePuzzleScript('geri-sayim', seed, new Set());
    const s = ScriptSchema.parse(script);
    const total = s.scenes.reduce((t, x) => t + x.durationSec, 0);
    assert.ok(total >= 20 && total <= 40, `tohum ${seed}: ${total} sn`);
    assert.equal(hashes.length, 3);
    assert.equal(new Set(hashes).size, 3);
    const text = [s.hookText, s.caption, ...s.scenes.map((x) => x.voiceover)].join(' ');
    assert.doesNotMatch(text, /%|\bIQ\b|dahi|zeki|yüzde/i, `tohum ${seed}: ${text}`);
    assert.ok(s.hashtags.length <= 5);
    assert.ok(s.scenes[0]!.voiceover.split(/\s+/).length <= 6, s.scenes[0]!.voiceover);
  }
});

test('aynı tohum aynı videoyu verir; görülen bulmaca tekrar çıkmaz', () => {
  const a = generatePuzzleScript('geri-sayim', 99, new Set());
  const b = generatePuzzleScript('geri-sayim', 99, new Set());
  assert.deepEqual(a, b);
  const c = generatePuzzleScript('geri-sayim', 99, new Set(a.hashes));
  for (const h of c.hashes) assert.ok(!a.hashes.includes(h));
});

test('işaretler sesli okunur', () => {
  assert.equal(speakMath('Adım ×3'), 'Adım 3 katı');
  assert.equal(speakMath('Her sayı bir öncekinin 3 katı.'), 'Her sayı bir öncekinin 3 katı.'); // açıklamalarda × yok
  assert.equal(speakMath('biri +3, diğeri −2.'), 'biri artı 3, diğeri eksi 2.');
});
