import { PgBoss } from 'pg-boss';
import { alert } from './alerts.js';
import { COLLECT_METRICS, registerMetricJobs } from './jobs/metrics.js';
import { POLL_CONTAINER, PUBLISH, registerPublishJobs, requeueHeld } from './jobs/publish.js';
import { MATCH_MANUAL, registerManualJobs } from './jobs/manual.js';
import { registerProductionJobs } from './jobs/production.js';
import { registerMaintenanceJobs } from './jobs/bakim.js';
import { REFRESH_TOKENS, registerTokenJobs } from './jobs/tokens.js';

const boss = new PgBoss(process.env.DATABASE_URL!);
boss.on('error', (e) => void alert(`pg-boss hatası: ${e.message}`));
await boss.start();

for (const q of [PUBLISH, POLL_CONTAINER, MATCH_MANUAL, COLLECT_METRICS, REFRESH_TOKENS]) {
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

const requeued = await requeueHeld(boss);
if (requeued) await alert(`▶️ Kill switch kapalı: bekletilen ${requeued} yayın yeniden kuyruğa alındı.`);

console.log('Worker çalışıyor');
