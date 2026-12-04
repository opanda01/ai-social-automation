// Senaryo havuzu (yol haritası Faz 5). Senaryolar Claude Code oturumunda yazılır: niches/senaryolar/<niş>/*.json
//   npm run havuz -- --nis psikoloji --dogrula                 → yalnızca kontrol (veritabanı gerekmez)
//   npm run havuz -- --nis psikoloji --ekle niches/senaryolar/psikoloji
//   npm run havuz -- --nis psikoloji --ekle <dosya.json> --no-kaynak-kontrolu
//   npm run havuz -- --nis psikoloji --listele
// Kontroller: şema + format kuralları, kaynaklar (DOI Crossref'te mi, bağlantı açılıyor mu), kırmızı çizgi notu,
// benzerlik (son içerikler ve konulara karşı, eşik 0,85; yalnızca --ekle).
import { readyFormats } from '@ro/pipeline';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { cliArgs } from '@ro/core';
import { loadNiches } from '@ro/core';
import { parsePoolFile, scriptChecks, verifyClaims } from '@ro/pipeline';
import { ROOT } from '@ro/tts';

const { values: a } = parseArgs({
  args: cliArgs(),
  options: {
    nis: { type: 'string', default: 'psikoloji' },
    ekle: { type: 'string', multiple: true },
    dogrula: { type: 'boolean', default: false },
    listele: { type: 'boolean', default: false },
    'kaynak-kontrolu': { type: 'boolean', default: true },
  },
  allowNegative: true,
});

const niche = loadNiches(join(ROOT, 'niches')).find((n) => n.slug === a.nis);
if (!niche) throw new Error(`Unknown niche: ${a.nis}`);
const ready = readyFormats(niche);

if (a.listele) {
  const { db } = await import('@ro/db');
  const { repo } = await import('../index.js');
  const nicheId = (await repo.syncNiches([niche])).get(niche.slug)!;
  const stock = await repo.poolStock(nicheId);
  const { rows } = await db().query<{ title: string; status: string; f: string; file: string | null }>(
    `SELECT title, status, script->>'formatId' f, script_file file FROM idea WHERE niche_id=$1 AND script IS NOT NULL ORDER BY status, created_at`,
    [nicheId],
  );
  console.log(`${niche.name} pool: ${stock.total} unused scripts ${JSON.stringify(stock.byFormat)}`);
  for (const r of rows) console.log(`  ${r.status === 'new' ? '○' : '●'} [${r.f}] ${r.title}${r.file ? `  (${r.file})` : ''}`);
  await db().end();
  process.exit(0);
}

const inputs = a.ekle?.length ? a.ekle : [join('niches', 'senaryolar', niche.slug)];
const files = inputs.flatMap((p) => {
  const abs = resolve(process.env.INIT_CWD ?? process.cwd(), p);
  if (!existsSync(abs)) throw new Error(`Not found: ${abs}`);
  return statSync(abs).isDirectory()
    ? readdirSync(abs)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((f) => join(abs, f))
    : [abs];
});
if (!files.length) throw new Error('No script files found');

const write = !a.dogrula;
let repoMod: typeof import('../index.js')['repo'] | undefined;
let nicheId = '';
if (write) {
  repoMod = (await import('../index.js')).repo;
  nicheId = (await repoMod.syncNiches([niche])).get(niche.slug)!;
}

let okCount = 0;
for (const file of files) {
  const rel = relative(ROOT, file).replaceAll('\\', '/');
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    console.log(`✗ ${rel}\n    Invalid JSON: ${(e as Error).message}`);
    continue;
  }
  const p = parsePoolFile(json, ready);
  const issues = [...p.issues];
  if (p.kontrol && p.kontrol.kirmiziCizgiler.length < niche.redLines.length) {
    issues.push(`kontrol.kirmiziCizgiler has ${p.kontrol.kirmiziCizgiler.length} items; the niche has ${niche.redLines.length} red lines, write one line for each`);
  }
  if (p.script && a['kaynak-kontrolu']) {
    for (const c of await verifyClaims(p.script)) if (!c.ok) issues.push(`${c.name}: ${c.detail}`);
  }
  if (issues.length || !p.script) {
    console.log(`✗ ${rel}\n${issues.map((i) => `    • ${i}`).join('\n')}`);
    continue;
  }
  const dur = p.script.scenes.reduce((t, s) => t + s.durationSec, 0);
  const warn = scriptChecks(p.script).filter((c) => !c.ok);
  const summary =
    `"${p.script.title}" · ${p.script.formatId} · ~${dur.toFixed(1)} s · ${p.script.claims.length} sources` +
    warn.map((c) => `\n    ⚠ ${c.name}: ${c.detail}`).join('');
  if (!write) {
    console.log(`✓ ${rel}\n    ${summary}`);
    okCount++;
    continue;
  }
  const r = await repoMod!.addPoolScript(nicheId, p.konu!, p.script, p.kontrol, rel);
  if (r.status === 'reddedildi') {
    console.log(`✗ ${rel}\n    • ${r.reason}`);
  } else {
    console.log(`✓ ${rel} → ${r.status}\n    ${summary}`);
    okCount++;
  }
}

console.log(`\n${okCount}/${files.length} scripts ${write ? 'added to the pool' : 'passed checks'}.${a['kaynak-kontrolu'] ? '' : ' (source check OFF)'}`);
if (write) await (await import('@ro/db')).db().end();
process.exitCode = okCount === files.length ? 0 : 1;
