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
import { cliArgs } from '@ro/core';
import { loadNiches } from '@ro/core';
import { ClaudeProvider, type LLMProvider } from '@ro/llm';
import { FORMAT_ID } from '../formats/hikaye-anlatimi.js';
import { FakeLLM } from '../generate/fake-llm.js';
import { verifyClaims } from '../generate/sources.js';
import { StoryRejectedError, generateStory, reviewStory } from '../generate/story.js';

const root = resolve(import.meta.dirname, '../../../..');
const { values: a } = parseArgs({
  args: cliArgs(),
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

if (a.format !== FORMAT_ID) fail(`Only the "${FORMAT_ID}" format can be generated for now.`);
const niche = loadNiches(join(root, 'niches')).find((n) => n.slug === a.nis) ?? fail(`Unknown niche: ${a.nis}`);
const topic = a.konu ?? (a.sahte ? 'Diyojen ve İskender' : fail('--konu (topic) is required, e.g. --konu "Diyojen ve İskender"'));

let llm: LLMProvider;
if (a.sahte) {
  const draft = JSON.parse(readFileSync(join(import.meta.dirname, '../generate/fixtures/diyojen-taslak.json'), 'utf8'));
  llm = new FakeLLM({ 'psy-story@1': [draft], 'psy-review@1': [{ issues: [] }] });
  console.log('Fake model: no API calls, cost 0.');
} else {
  if (!process.env.ANTHROPIC_API_KEY) fail('ANTHROPIC_API_KEY is not set. Add it to .env (see .env.example).');
  llm = new ClaudeProvider();
  console.log('Using the Claude API (Sonnet 5.5 for the script, Haiku 5.5 for review). Estimated cost: 0.05-0.10 USD, at most ~0.20 USD with a retry.');
}

console.log(`Niche: ${niche.slug} · Format: ${FORMAT_ID} · Topic: ${topic}`);
try {
  const story = await generateStory(llm, { niche, topic, notes: a.not });
  console.log(`✓ Script ready (attempt ${story.attempts}, ${story.model})`);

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
  console.log(`\n"${story.script.title}" · ${story.script.scenes.length} scenes · ~${dur.toFixed(1)} s (estimate) · hook: ${story.script.hookType}`);
  for (const s of story.script.scenes) console.log(`  [${s.startSec.toFixed(1).padStart(4)} s] ${s.component.padEnd(14)} ${s.voiceover}`);
  console.log('\nSources:');
  for (const s of sources) console.log(`  ${s.ok ? '✓' : '✗'} ${s.name} — ${s.detail}`);
  console.log('\nRed-line review (Haiku):');
  if (!review.data.issues.length) console.log('  ✓ no issues');
  for (const i of review.data.issues) console.log(`  ${i.severity === 'engel' ? '✗' : '!'} [${i.sceneId}] ${i.text}`);
  console.log(`\nStatus: ${status} · cost: ${totalCost.toFixed(4)} USD`);
  console.log(`Script: ${scriptPath}\nReport: ${reportPath}`);
  console.log(`Voice it: npm run seslendir -- --senaryo "${scriptPath}" --nis ${niche.slug}`);
} catch (e) {
  if (e instanceof StoryRejectedError) fail(`${e.message}\nSpent: ${e.costUsd.toFixed(4)} USD`);
  // Anthropic SDK hataları: status + API mesajı yeterli, yığın izi gereksiz
  const apiErr = e as { status?: number; apiMessage?: string; requestID?: string };
  if (typeof apiErr.status === 'number') {
    const hint =
      apiErr.apiMessage && /credit balance/i.test(apiErr.apiMessage)
        ? 'No credit on the Anthropic account: add credit at console.anthropic.com → Plans & Billing.'
        : apiErr.status === 401
          ? 'Invalid API key; check ANTHROPIC_API_KEY in .env.'
          : apiErr.status === 429
            ? 'Rate limited; try again shortly.'
            : 'Unexpected API error.';
    fail(`Claude API ${apiErr.status}: ${hint}\n  API message: ${apiErr.apiMessage ?? '-'}\n  Request: ${apiErr.requestID ?? '-'}`);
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
