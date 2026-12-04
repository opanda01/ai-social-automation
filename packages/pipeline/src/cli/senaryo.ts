// Konu → Hikâye Anlatımı senaryosu (docs/video-tasarim-plani.md §10.3, adım 2).
//
//   npm run senaryo -- --konu "Diyojen ve İskender"                 # Claude API (ücretli, ~0,05-0,10 USD)
//   npm run senaryo -- --konu "..." --not "fener hikâyesini kullan"
//   npm run senaryo -- --sahte                                       # API'siz, ücretsiz deneme
//
// Çıktı: out/<niş>/<tarih-video>/senaryo.json (render'a girer) ve rapor.json (kontroller, maliyet).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { loadNiches } from '@ro/core';
import { ClaudeProvider, type LLMProvider } from '@ro/llm';
import { FORMAT_ID } from '../formats/hikaye-anlatimi.js';
import { FakeLLM } from '../generate/fake-llm.js';
import { verifyClaims } from '../generate/sources.js';
import { StoryRejectedError, generateStory, reviewStory } from '../generate/story.js';

const root = resolve(import.meta.dirname, '../../../..');
const { values: a } = parseArgs({
  options: {
    nis: { type: 'string', default: 'psikoloji' },
    format: { type: 'string', default: FORMAT_ID },
    konu: { type: 'string' },
    not: { type: 'string' },
    sahte: { type: 'boolean', default: false },
    'kaynak-kontrolu': { type: 'boolean', default: true },
  },
  allowNegative: true,
});

if (a.format !== FORMAT_ID) fail(`Şimdilik yalnızca "${FORMAT_ID}" formatı üretilebiliyor.`);
const niche = loadNiches(join(root, 'niches')).find((n) => n.slug === a.nis) ?? fail(`Niş bulunamadı: ${a.nis}`);
const topic = a.konu ?? (a.sahte ? 'Diyojen ve İskender' : fail('--konu gerekli (ör. --konu "Diyojen ve İskender")'));

let llm: LLMProvider;
if (a.sahte) {
  const draft = JSON.parse(readFileSync(join(import.meta.dirname, '../generate/fixtures/diyojen-taslak.json'), 'utf8'));
  llm = new FakeLLM({ 'psy-story@1': [draft], 'psy-review@1': [{ issues: [] }] });
  console.log('Sahte model: API çağrısı yok, maliyet 0.');
} else {
  if (!process.env.ANTHROPIC_API_KEY) fail('ANTHROPIC_API_KEY tanımlı değil. Kök dizindeki .env dosyasına ekle (bkz. .env.example).');
  llm = new ClaudeProvider();
  console.log('Claude API kullanılıyor (Sonnet 5.5 senaryo + Haiku 5.5 kontrol). Tahmini maliyet: 0,05-0,10 USD, yeniden denemeyle en çok ~0,20 USD.');
}

console.log(`Niş: ${niche.slug} · Format: ${FORMAT_ID} · Konu: ${topic}`);
try {
  const story = await generateStory(llm, { niche, topic, notes: a.not });
  console.log(`✓ Senaryo hazır (${story.attempts}. deneme, ${story.model})`);

  const review = await reviewStory(llm, niche, story.script);
  const sources = a['kaynak-kontrolu'] ? await verifyClaims(story.script) : [];
  const totalCost = story.costUsd + review.costUsd;
  const blockers = review.data.issues.filter((i) => i.severity === 'engel');
  const badSources = sources.filter((s) => !s.ok);
  const status = blockers.length || badSources.length ? 'duzeltilmeli' : 'onaya-hazir';

  // Niş ve video bazında klasör: out/<niş>/<tarih-video>/ (seslendirme ve render aynı klasöre yazar)
  const videoDir = join(root, 'out', niche.slug, `${new Date().toISOString().slice(0, 10)}-${slugify(story.script.title)}`);
  mkdirSync(videoDir, { recursive: true });
  const scriptPath = join(videoDir, 'senaryo.json');
  const reportPath = join(videoDir, 'rapor.json');
  writeFileSync(scriptPath, JSON.stringify(story.script, null, 2) + '\n');
  writeFileSync(
    reportPath,
    JSON.stringify(
      {
        status,
        niche: niche.slug,
        topic,
        promptVersion: story.promptVersion,
        model: story.model,
        attempts: story.attempts,
        rejectedAttempts: story.rejected,
        costUsd: Number(totalCost.toFixed(4)),
        review: review.data.issues,
        sources,
        artBriefs: story.draft.scenes.map((s) => ({ id: s.id, artBrief: 'artBrief' in s ? s.artBrief : null })),
      },
      null,
      2,
    ) + '\n',
  );

  const dur = story.script.scenes.reduce((t, s) => t + s.durationSec, 0);
  console.log(`\n"${story.script.title}" · ${story.script.scenes.length} sahne · ~${dur.toFixed(1)} sn (tahmini) · kanca: ${story.script.hookType}`);
  for (const s of story.script.scenes) console.log(`  [${s.startSec.toFixed(1).padStart(4)} sn] ${s.component.padEnd(14)} ${s.voiceover}`);
  console.log('\nKaynaklar:');
  for (const s of sources) console.log(`  ${s.ok ? '✓' : '✗'} ${s.name} — ${s.detail}`);
  console.log('\nKırmızı çizgi kontrolü (Haiku):');
  if (!review.data.issues.length) console.log('  ✓ sorun bulunmadı');
  for (const i of review.data.issues) console.log(`  ${i.severity === 'engel' ? '✗' : '!'} [${i.sceneId}] ${i.text}`);
  console.log(`\nDurum: ${status} · maliyet: ${totalCost.toFixed(4)} USD`);
  console.log(`Senaryo: ${scriptPath}\nRapor:   ${reportPath}`);
  console.log(`Seslendir: npm run seslendir -- --senaryo "${scriptPath}" --nis ${niche.slug}`);
} catch (e) {
  if (e instanceof StoryRejectedError) fail(`${e.message}\nHarcanan: ${e.costUsd.toFixed(4)} USD`);
  // Anthropic SDK hataları: status + API mesajı yeterli, yığın izi gereksiz
  const apiErr = e as { status?: number; apiMessage?: string; requestID?: string };
  if (typeof apiErr.status === 'number') {
    const hint =
      apiErr.apiMessage && /credit balance/i.test(apiErr.apiMessage)
        ? 'Anthropic hesabında kredi yok: console.anthropic.com → Plans & Billing bölümünden kredi yükle.'
        : apiErr.status === 401
          ? 'API anahtarı geçersiz; .env içindeki ANTHROPIC_API_KEY değerini kontrol et.'
          : apiErr.status === 429
            ? 'Hız sınırına takıldı; biraz sonra yeniden dene.'
            : 'Beklenmeyen API hatası.';
    fail(`Claude API ${apiErr.status}: ${hint}\n  API mesajı: ${apiErr.apiMessage ?? '-'}\n  İstek: ${apiErr.requestID ?? '-'}`);
  }
  throw e;
}

function slugify(s: string) {
  const map: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u' };
  return s
    .toLocaleLowerCase('tr')
    .replace(/[çğıİöşü]/g, (c) => map[c] ?? c)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
}

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}
