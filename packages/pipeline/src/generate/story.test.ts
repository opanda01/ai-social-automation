import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { loadNiches } from '@ro/core';
import { toClaudeSchema } from '@ro/llm';
import { HikayeDraft, HikayeScript, draftIssues, draftToScript } from '../formats/hikaye-anlatimi.js';
import { FakeLLM } from './fake-llm.js';
import { verifyClaims } from './sources.js';
import { ReviewSchema, StoryRejectedError, generateStory, reviewStory } from './story.js';

const ROOT = resolve(import.meta.dirname, '../../../..');
const niche = loadNiches(join(ROOT, 'niches')).find((n) => n.slug === 'psikoloji')!;
const fixture = () => JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures/diyojen-taslak.json'), 'utf8'));
const badDraft = () => {
  const d = fixture();
  d.scenes[0].voiceover = 'Dünyanın en güçlü kralı bir gün fıçıda yaşayan adama eğildi.';
  d.scenes[4].quote = 'Gölge yapma.';
  return d;
};

test('örnek taslak şemaya ve format kurallarına uyar', () => {
  const d = HikayeDraft.parse(fixture());
  assert.deepEqual(draftIssues(d), []);
  const s = HikayeScript.parse(draftToScript(d));
  const total = s.scenes.reduce((t, sc) => t + sc.durationSec, 0);
  assert.ok(total >= 30 && total <= 40, `süre ${total}`);
  assert.equal(s.scenes[0]!.component, 'story-cover');
  assert.ok(s.scenes[0]!.durationSec <= 2.5);
});

test('elle yazılmış video örneği (psy-story-01) render şemasına uyar', () => {
  const sample = JSON.parse(readFileSync(join(ROOT, 'packages/video/samples/psy-story-01.json'), 'utf8'));
  assert.ok(HikayeScript.safeParse(sample).success);
});

test('taslak ve kontrol şemaları Claude structured outputs biçimine çevrilebilir', () => {
  assert.doesNotThrow(() => toClaudeSchema(HikayeDraft));
  assert.doesNotThrow(() => toClaudeSchema(ReviewSchema));
});

test('kurallara uymayan taslak sorun listesiyle yeniden istenir', async () => {
  const llm = new FakeLLM({ 'psy-story@1': [badDraft(), fixture()] });
  const r = await generateStory(llm, { niche, topic: 'test' });
  assert.equal(r.attempts, 2);
  assert.match(r.rejected[0]!.join(' '), /Hook has 10 words/);
  assert.match(r.rejected[0]!.join(' '), /quote in the bubble/);
  assert.match(llm.calls[1]!.user, /reddedildi/);
});

test('iki deneme de kötüyse senaryo reddedilir', async () => {
  const llm = new FakeLLM({ 'psy-story@1': [badDraft(), badDraft()] });
  await assert.rejects(generateStory(llm, { niche, topic: 'test' }), StoryRejectedError);
});

test('sistem promptu nişin kırmızı çizgilerini içerir', async () => {
  const llm = new FakeLLM({ 'psy-story@1': [fixture()], 'psy-review@1': [{ issues: [] }] });
  const r = await generateStory(llm, { niche, topic: 'test' });
  for (const line of niche.redLines) assert.ok(llm.calls[0]!.system.includes(line));
  const review = await reviewStory(llm, niche, r.script);
  assert.deepEqual(review.data.issues, []);
});

/* Kaynak doğrulama: ağ yerine sahte fetch (CI'da dış servise bağımlı olmasın) */
const fakeFetch = (routes: Record<string, { status: number; body?: unknown }>): typeof fetch =>
  (async (url: string | URL | Request) => {
    const key = Object.keys(routes).find((k) => String(url).includes(k));
    const r = key ? routes[key]! : { status: 404 };
    return new Response(r.body ? JSON.stringify(r.body) : null, { status: r.status });
  }) as typeof fetch;

test('uydurma DOI ve başlığı tutmayan künye yakalanır; doğru DOI geçer', async () => {
  const s = draftToScript(HikayeDraft.parse(fixture()));
  const title = 'The relationship between materialism and personal well-being: A meta-analysis.';
  const fetchFn = fakeFetch({
    a0037409: { status: 200, body: { message: { title: [title], issued: { 'date-parts': [[2014]] } } } },
    'perseus.org': { status: 200 },
  });
  const ok = await verifyClaims(s, fetchFn);
  assert.ok(ok.every((c) => c.ok), JSON.stringify(ok));

  s.claims = [
    { text: 'x', sourceUrl: 'https://doi.org/10.1037/a9999999', sourceTitle: 'Uydurma çalışma' },
    { text: 'y', sourceUrl: 'https://doi.org/10.1037/a0037409', sourceTitle: 'Smith (2010). Power posing boosts confidence' },
  ];
  const bad = await verifyClaims(s, fetchFn);
  assert.match(bad[0]!.detail, /not registered/);
  assert.match(bad[1]!.detail, /title does not match/);
  assert.ok(bad.every((c) => !c.ok));
});

test('geri çekilmiş yayın DOI doğru olsa da reddedilir (Crossref updated-by ya da başlık)', async () => {
  const s = draftToScript(HikayeDraft.parse(fixture()));
  const title = 'Procrastination, Deadlines, and Performance: Self-Control by Precommitment';
  s.claims = [
    { text: 'x', sourceUrl: 'https://doi.org/10.1111/1467-9280.00441', sourceTitle: `Ariely & Wertenbroch (2002). ${title}` },
    { text: 'y', sourceUrl: 'https://doi.org/10.1037/a0037409', sourceTitle: `Örnek (2014). ${title}` },
    { text: 'z', sourceUrl: 'https://doi.org/10.1037/eoc0001', sourceTitle: `Örnek (2015). ${title}` },
  ];
  const fetchFn = fakeFetch({
    '00441': { status: 200, body: { message: { title: [`RETRACTED: ${title}`], 'updated-by': [{ type: 'retraction', DOI: '10.1177/x' }] } } },
    a0037409: { status: 200, body: { message: { title: [title], 'updated-by': [{ type: 'retraction' }] } } },
    eoc0001: { status: 200, body: { message: { title: [title], 'updated-by': [{ type: 'expression_of_concern' }] } } },
  });
  const r = await verifyClaims(s, fetchFn);
  assert.match(r[0]!.detail, /retracted/);
  assert.match(r[1]!.detail, /retracted/);
  assert.match(r[2]!.detail, /expression of concern/);
  assert.ok(r.every((c) => !c.ok));
});
