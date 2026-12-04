import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { parsePoolFile } from '../pool.js';
import { MitDraft, mitIssues } from './mit-gercek.js';

const DIR = resolve(import.meta.dirname, '../../../../niches/senaryolar/psikoloji');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const load = (f: string) => JSON.parse(readFileSync(join(DIR, f), 'utf8'));
const READY = ['hikaye-anlatimi', 'mit-mi-gercek-mi'];

test('psikoloji havuzundaki tüm senaryolar (hikâye + mit) çevrimdışı kurallardan geçer', () => {
  const byFormat: Record<string, number> = {};
  for (const f of files) {
    const p = parsePoolFile(load(f), READY);
    assert.deepEqual(p.issues, [], f);
    byFormat[p.script!.formatId] = (byFormat[p.script!.formatId] ?? 0) + 1;
    // Her senaryoda en az bir hakemli DOI kaynağı (§3.3)
    assert.ok(p.script!.claims.some((c) => /doi\.org\/10\./.test(c.sourceUrl)), f);
  }
  assert.ok((byFormat['mit-mi-gercek-mi'] ?? 0) >= 1 && (byFormat['hikaye-anlatimi'] ?? 0) >= 1, JSON.stringify(byFormat));
});

test('Mit formatı kural ihlallerini yakalar: hüküm yok, DOI yok, uzun kanca, son sahne soru değil', () => {
  const base = MitDraft.parse(load('mit-21-gun.json').taslak);
  const noVerdict = { ...base, scenes: base.scenes.filter((s) => s.component !== 'myth-verdict') };
  assert.match(mitIssues(noVerdict).join(), /verdict/);
  const noDoi = { ...base, claims: [{ ...base.claims[0]!, sourceUrl: 'https://example.org/x' }] };
  assert.match(mitIssues(noDoi).join(), /doi\.org/);
  const longHook = { ...base, scenes: [{ ...base.scenes[0]!, voiceover: 'Bir alışkanlık tam olarak yirmi bir günde oluşur' }, ...base.scenes.slice(1)] } as MitDraft;
  assert.match(mitIssues(longHook).join(), /Hook/);
  const lastNotQ = { ...base, scenes: base.scenes.slice(0, -1) };
  assert.match(mitIssues(lastNotQ).join(), /myth-question/);
});
