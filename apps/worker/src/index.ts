import { PgBoss } from 'pg-boss';
import { errorText } from '@ro/production';
import { alert } from './alerts.js';
import { COLLECT_METRICS, registerMetricJobs } from './jobs/metrics.js';
import { KILL_WATCH, POLL_CONTAINER, PUBLISH, registerPublishJobs, requeueHeld } from './jobs/publish.js';
import { MATCH_MANUAL, registerManualJobs } from './jobs/manual.js';
import { registerProductionJobs } from './jobs/production.js';
import { registerMaintenanceJobs } from './jobs/bakim.js';
import { REFRESH_TOKENS, registerTokenJobs } from './jobs/tokens.js';

// Ortam doğrulaması: eksikse okunur mesajla dur (değer yazdırılmaz)
const dbUrl = process.env.DATABASE_URL?.trim();
if (!dbUrl) {
  console.error('✗ DATABASE_URL is empty: check the .env file');
  process.exit(1);
}

// Beklenmedik hata: önce uyar (en çok 10 sn), sonra çık
let crashing = false;
const crash = async (kind: string, e: unknown) => {
  if (crashing) return;
  crashing = true;
  console.error(`[FATAL] ${kind}`, e);
  await alert(`🛑 The worker is stopping (${kind}): ${errorText(e)}`);
  process.exit(1);
};
process.on('unhandledRejection', (e) => void crash('unhandledRejection', e));
process.on('uncaughtException', (e) => void crash('uncaughtException', e));

const boss = new PgBoss(dbUrl);
boss.on('error', (e) => void alert(`pg-boss error: ${e.message}`));
await boss.start();

for (const q of [PUBLISH, POLL_CONTAINER, KILL_WATCH, MATCH_MANUAL, COLLECT_METRICS, REFRESH_TOKENS]) {
  await boss.createQueue(q);
}

registerPublishJobs(boss);
registerManualJobs(boss);
registerMetricJobs(boss);
registerTokenJobs(boss);
await registerProductionJobs(boss);
await registerMaintenanceJobs(boss);

const tz = 'Europe/Istanbul';
await boss.schedule(COLLECT_METRICS, '5 * * * *', {}, { tz }); // her saat :05
await boss.schedule(REFRESH_TOKENS, '0 4 * * *', {}, { tz }); // her gün 04:00
await boss.schedule(KILL_WATCH, '* * * * *', {}, { retryLimit: 0, singletonKey: 'kill-izle' }); // her dakika

const requeued = await requeueHeld(boss);
if (requeued) await alert(`▶️ Kill switch is off: ${requeued} held publications queued again.`);

// Düzgün kapanış: çalışan işler bitsin (en çok 30 sn), sonra çık. İkinci sinyal beklemeden çıkar.
let stopping = false;
const stop = async (signal: string) => {
  if (stopping) process.exit(1);
  stopping = true;
  console.log(`${signal}: the worker is stopping (waiting up to 30 s for running jobs)…`);
  try {
    await boss.stop({ graceful: true, timeout: 30_000 });
  } catch (e) {
    console.error('Error while stopping', e);
  }
  process.exit(0);
};
process.on('SIGINT', () => void stop('SIGINT'));
process.on('SIGTERM', () => void stop('SIGTERM'));

console.log('Worker running');
