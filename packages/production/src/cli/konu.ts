// Konu havuzu.
//   npm run konu -- --nis psikoloji --listele
//   npm run konu -- --nis psikoloji --ekle "Sokrates ve baldıran zehri" --ekle "Thales ve zeytin presleri"
//   npm run konu -- --nis psikoloji --dosya niches/konular/psikoloji.txt
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { cliArgs } from '@ro/core';
import { loadNiches } from '@ro/core';
import { db } from '@ro/db';
import { ROOT } from '@ro/tts';
import { repo } from '../index.js';

const { values: a } = parseArgs({
  args: cliArgs(),
  options: {
    nis: { type: 'string', default: 'psikoloji' },
    ekle: { type: 'string', multiple: true },
    dosya: { type: 'string' },
    listele: { type: 'boolean', default: false },
  },
});

const niche = loadNiches(join(ROOT, 'niches')).find((n) => n.slug === a.nis);
if (!niche) throw new Error(`Unknown niche: ${a.nis}`);
const nicheId = (await repo.syncNiches([niche])).get(niche.slug)!;

const titles = [...(a.ekle ?? [])];
if (a.dosya) {
  const p = resolve(process.env.INIT_CWD ?? process.cwd(), a.dosya);
  if (!existsSync(p)) throw new Error(`File not found: ${p}`);
  titles.push(...readFileSync(p, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')));
}

for (const t of titles) {
  const r = await repo.addIdea(nicheId, t);
  const icon = r.status === 'new' ? '✓' : r.status === 'zaten-var' ? '·' : '✗';
  const why = r.status === 'rejected_similar' ? ` (too similar to "${r.similarTo}", ${(r.score * 100).toFixed(0)}%)` : r.status === 'zaten-var' ? ' (already exists)' : '';
  console.log(`${icon} ${t}${why}`);
}

if (a.listele || !titles.length) {
  const rows = await repo.listIdeas(nicheId);
  const label: Record<string, string> = { new: 'waiting', selected: 'used', used: 'used', rejected_similar: 'too similar' };
  console.log(`\n${niche.name} topics (${rows.filter((r) => r.status === 'new').length} waiting):`);
  for (const r of rows) console.log(`  [${(label[r.status] ?? r.status).padEnd(15)}] ${r.title}`);
}
await db().end();
