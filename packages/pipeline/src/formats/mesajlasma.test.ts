import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { parsePoolFile } from '../pool.js';
import { sceneMinSec, sohbetIssues, SohbetDraft } from './mesajlasma.js';

const DIR = resolve(import.meta.dirname, '../../../../niches/senaryolar/ai-cift');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const load = (f: string) => JSON.parse(readFileSync(join(DIR, f), 'utf8'));

test('havuzdaki tüm Mesajlaşma senaryoları kurallardan geçer (20-30 sn, kanca ≤ 6 kelime, iki karakter)', () => {
  assert.ok(files.length >= 2, `${files.length} dosya`);
  for (const f of files) {
    const p = parsePoolFile(load(f), ['mesajlasma']);
    assert.deepEqual(p.issues, [], f);
    const total = p.script!.scenes.reduce((t, s) => t + s.durationSec, 0);
    assert.ok(total >= 20 && total <= 30, `${f}: ${total} sn`);
    assert.equal(p.script!.scenes[0]!.props.perspective !== undefined, true);
  }
});

test('kural ihlalleri yakalanır: uzun kanca, tek taraflı sohbet, emoji, AI notu', () => {
  const base = SohbetDraft.parse(load(files[0]!).taslak);
  const longHook = { ...base, scenes: [{ ...base.scenes[0]!, text: 'Bu kanca altı kelimeden çok daha uzun bir mesaj', voiceover: undefined }, ...base.scenes.slice(1)] } as SohbetDraft;
  assert.match(sohbetIssues(longHook).join(), /Hook/);
  const oneSided = { ...base, scenes: base.scenes.map((s) => (s.component === 'chat-msg' ? { ...s, from: 'ece' as const } : s)) };
  assert.match(sohbetIssues(oneSided).join(), /Both characters/);
  const emoji = { ...base, scenes: [...base.scenes.slice(0, -1), { component: 'chat-msg' as const, id: 'son', from: 'ece' as const, text: 'Tamam 🙂' }] };
  assert.match(sohbetIssues(emoji).join(), /emoji/);
  assert.match(sohbetIssues({ ...base, caption: 'Açıklama' }).join(), /yapay zekâ/);
});

test('okuma süresi: uzun mesaj daha uzun kalır, tepki en az 3,2 sn', () => {
  assert.equal(sceneMinSec('chat-react', 'x'), 3.2);
  assert.equal(sceneMinSec('chat-msg', 'Tamam.'), 2.6);
  assert.ok(sceneMinSec('chat-msg', 'Kapının önündeki mi? Elimde tutuyorum, gel bak.') > 4);
});
