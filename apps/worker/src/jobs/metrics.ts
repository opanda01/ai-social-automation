import type { PgBoss } from 'pg-boss';
import { isDue } from '@ro/analytics';
import { db } from '@ro/db';
import { InstagramAdapter } from '@ro/publishers';
import { alert } from '../alerts.js';
import { getAccount } from '../accounts.js';

export const COLLECT_METRICS = 'collect-metrics';

const ig = new InstagramAdapter();

/** Saatte bir tetiklenir; her yayın için ölçüm zamanı gelmişse anlık görüntü alır. */
export function registerMetricJobs(boss: PgBoss) {
  boss.work(COLLECT_METRICS, async () => {
    const { rows } = await db().query<{ id: string; account_id: string; platform_post_id: string; published_at: Date; last: Date | null }>(
      `SELECT p.id, p.account_id, p.platform_post_id, p.published_at, max(m.measured_at) AS last
         FROM publication p LEFT JOIN metric_snapshot m ON m.publication_id = p.id
        WHERE p.status = 'published'
        GROUP BY p.id`,
    );
    const failed: string[] = [];
    for (const r of rows) {
      if (!isDue(r.published_at, r.last)) continue;
      try {
        const account = await getAccount(r.account_id);
        const { values, raw } = await ig.fetchMetrics({ platform: 'instagram', postId: r.platform_post_id }, account);
        for (const [metric, value] of Object.entries(values)) {
          // value null ise "veri yok" olarak saklanır; ham JSON hiç silinmez
          await db().query(`INSERT INTO metric_snapshot (publication_id, metric, value, raw) VALUES ($1, $2, $3, $4)`, [
            r.id,
            metric,
            value,
            raw,
          ]);
        }
      } catch (e) {
        // Bir yayının hatası diğerlerini durdurmasın
        failed.push(`${r.id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (failed.length) await alert(`Metrics: ${failed.length} publications failed. First: ${failed[0]!.slice(0, 300)}`);
  });
}
