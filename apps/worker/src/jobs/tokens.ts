import type { PgBoss } from 'pg-boss';
import { db, encryptToken } from '@ro/db';
import { InstagramAdapter } from '@ro/publishers';
import { allAccounts } from '../accounts.js';
import { alert } from '../alerts.js';

export const REFRESH_TOKENS = 'refresh-tokens';

const ig = new InstagramAdapter();
const REFRESH_BEFORE_DAYS = 10;

/** Günlük: süresi dolmasına 10 günden az kalan tokenları yeniler. */
export function registerTokenJobs(boss: PgBoss) {
  boss.work(REFRESH_TOKENS, async () => {
    for (const a of await allAccounts()) {
      const daysLeft = (a.tokenExpiresAt.getTime() - Date.now()) / 86_400_000;
      if (daysLeft > REFRESH_BEFORE_DAYS) continue;
      try {
        const t = await ig.refreshAuth(a);
        await db().query('UPDATE account SET token_enc = $2, token_expires_at = $3 WHERE id = $1', [a.id, encryptToken(t.accessToken), t.expiresAt]);
      } catch (e) {
        await alert(`@${a.handle} token refresh failed (${daysLeft.toFixed(1)} days left): ${(e as Error).message}`);
      }
    }
  });
}
