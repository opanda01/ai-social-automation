import { PgBoss } from 'pg-boss';
import { alert } from './alerts.js';
import { COLLECT_METRICS, registerMetricJobs } from './jobs/metrics.js';
import { KILL_WATCH, POLL_CONTAINER, PUBLISH, registerPublishJobs, requeueHeld } from './jobs/publish.js';
import { MATCH_MANUAL, registerManualJobs } from './jobs/manual.js';
import { registerProductionJobs } from './jobs/production.js';
import { registerMaintenanceJobs } from './jobs/bakim.js';
import { REFRESH_TOKENS, registerTokenJobs } from './jobs/tokens.js';

const boss = new PgBoss(process.env.DATABASE_URL!);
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

console.log('Worker running');
