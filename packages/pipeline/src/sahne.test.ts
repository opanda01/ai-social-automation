import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { scriptChecks } from './checks.js';
import { draftToScript, SahneSchema, type HikayeDraft } from './formats/hikaye-anlatimi.js';

const DIR = fileURLToPath(new URL('../../../niches/senaryolar/psikoloji/', import.meta.url));

test('Sahne şeması: kara öğeleri, yeni pozlar ve yüzler geçerli', () => {
  const r = SahneSchema.safeParse({
    ogeler: [
      { t: 'zemin', y: 650 },
      { t: 'kuvet', x: 480, y: 650, dolu: 0.9, ic: [{ t: 'denizci', poz: 'kollar', yuz: 'sevinc', sakal: true }] },
      { t: 'masa', ic: [{ t: 'ekmek', altin: true }, { t: 'kadeh' }] },
      { t: 'denizci', poz: 'tut', tutar: 'kumsaati', yuz: 'ofke', duman: true, tacli: true, renk: 'mor' },
    ],
    planlar: [{ at: 2, degistir: [{ i: 1, dolu: 1 }] }],
  });
  assert.equal(r.success, true);
  assert.equal(SahneSchema.safeParse({ ogeler: [{ t: 'bilinmeyen' }] }).success, false);
});

test('Havuzdaki hikâye senaryolarının her sahnesinde sahne tarifi var ve kontrollerden uyarısız geçer', () => {
  const dosyalar = readdirSync(DIR).filter((f) => f.endsWith('.json'));
  let hikaye = 0;
  for (const f of dosyalar) {
    const j = JSON.parse(readFileSync(DIR + f, 'utf8')) as { formatId: string; taslak?: HikayeDraft };
    if (j.formatId !== 'hikaye-anlatimi' || !j.taslak) continue;
    hikaye++;
    for (const s of j.taslak.scenes) {
      if (s.component === 'story-cover' || s.component === 'story-scene') assert.ok(s.sahne, `${f}: ${s.id} sahnesinde "sahne" yok`);
    }
    const uyarilar = scriptChecks(draftToScript(j.taslak)).filter((c) => !c.ok);
    assert.deepEqual(uyarilar.map((c) => `${f}: ${c.name}`), []);
  }
  assert.ok(hikaye >= 1);
});
