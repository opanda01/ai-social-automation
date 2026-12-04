// Günlük üretimi elle çalıştırır (worker'ın sabah yaptığı işin aynısı, §10.2).
//   npm run uretim -- --nis psikoloji --sahte
//   npm run uretim -- --nis psikoloji --havuz                          # hazır senaryo havuzundan (LLM yok)
//   npm run uretim -- --nis psikoloji --sahte --tarih 2026-12-01     # başka bir gün gibi
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { cliArgs } from '@ro/core';
import { loadNiches } from '@ro/core';
import { db } from '@ro/db';
import { ROOT } from '@ro/tts';
import { errorText, llmFromEnv, notifierFromEnv, runDaily } from '../index.js';

const { values: a } = parseArgs({
  args: cliArgs(),
  options: {
    nis: { type: 'string', default: 'psikoloji' },
    sahte: { type: 'boolean', default: false },
    havuz: { type: 'boolean', default: false },
    tarih: { type: 'string' },
    'kaynak-kontrolu': { type: 'boolean', default: true },
  },
  allowNegative: true,
});
if (a.sahte) process.env.LLM_MODU = 'sahte';
if (a.havuz) process.env.LLM_MODU = 'havuz';

const niche = loadNiches(join(ROOT, 'niches')).find((n) => n.slug === a.nis);
if (!niche) throw new Error(`Unknown niche: ${a.nis}`);
const llm = llmFromEnv();
const notifier = notifierFromEnv();
console.log(`Daily production · ${niche.name} · script: ${llm.label} · notify: ${notifier.kind}`);

try {
  const res = await runDaily({
    niche,
    llm: llm.make(),
    llmLabel: llm.label,
    pool: llm.pool,
    notifier,
    now: a.tarih ? new Date(`${a.tarih}T09:00:00+03:00`) : undefined,
    verifySources: a['kaynak-kontrolu'],
  });
  console.log(`Result: ${JSON.stringify(res)}`);
} catch (e) {
  console.error(`✗ ${errorText(e)}`);
  process.exitCode = 1;
} finally {
  await db().end();
}
