// Telegram yokken onay/red (ya da Telegram'a erişilemediğinde yedek yol).
//   npm run onay -- --bekleyen
//   npm run onay -- --video <id> --karar onayla
//   npm run onay -- --video <id> --karar reddet --not "kaynak zayıf"
import { parseArgs } from 'node:util';
import { cliArgs } from '@ro/core';
import { db } from '@ro/db';
import { PgBoss } from 'pg-boss';
import { applyDecision } from '../index.js';

const { values: a } = parseArgs({
  args: cliArgs(),
  options: {
    video: { type: 'string' },
    karar: { type: 'string' },
    not: { type: 'string' },
    bekleyen: { type: 'boolean', default: false },
  },
});

if (a.bekleyen || !a.video) {
  const { rows } = await db().query<{ id: string; title: string; ok: boolean; local_path: string; created_at: Date }>(
    `SELECT v.id, c.script->>'title' title, (v.checks->>'ok')::boolean ok, v.local_path, v.created_at
       FROM variant v JOIN content c ON c.id=v.content_id
      WHERE v.approved_at IS NULL AND v.rejected_at IS NULL ORDER BY v.created_at`,
  );
  console.log(rows.length ? 'Videos waiting for approval:' : 'No videos waiting for approval.');
  for (const r of rows) console.log(`  ${r.id}  ${r.ok ? '✓' : '⚠ needs fixes'}  ${r.title}\n      ${r.local_path}`);
  await db().end();
  process.exit(0);
}

const decision = a.karar === 'onayla' ? 'onay' : a.karar === 'reddet' ? 'red' : null;
if (!decision) throw new Error('Use: --karar onayla (approve) | reddet (reject)');

// Onaylanan video yayına planlanırsa yayın işi kuyruğa eklenir (worker çalışınca yayınlar; durdurma anahtarına uyar)
let boss: PgBoss | null = null;
const res = await applyDecision(a.video, decision, 'komut-satiri', a.not, async (publicationId, startAfter) => {
  boss ??= new PgBoss(process.env.DATABASE_URL!);
  await boss.start();
  await boss.createQueue('publish');
  await boss.send('publish', { publicationId }, { startAfter, singletonKey: publicationId });
});
console.log(res.message);
await (boss as PgBoss | null)?.stop();
await db().end();
