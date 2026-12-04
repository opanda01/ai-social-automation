import type { PgBoss } from 'pg-boss';
import type { Account } from '@ro/core';
import { db } from '@ro/db';
import { notifierFromEnv, type ManualHandler } from '@ro/production';
import { InstagramAdapter, findManualUpload } from '@ro/publishers';
import { getAccount } from '../accounts.js';
import { loadPublication, type PubRow } from '../publications.js';

/**
 * Elle yayın akışı (yol haritası Faz 3.3): AI etiketi API ile ayarlanamazken (AI_ETIKETI_API kapalı)
 * video yayın saatinde Telegram'a paket olarak gelir, kullanıcı yükler, "Yükledim" deyince gönderi bulunup bağlanır.
 */
export const MATCH_MANUAL = 'elle-eslestir';
const PUBLISH = 'publish';
const RETRY_AFTER_SEC = 600; // gönderi bulunamazsa 10 dk sonra bir kez daha
const POSTPONE_SEC = 3600;

const ig = new InstagramAdapter();

/** Paketi bir kez gönderir (aynı yayın için ikinci paket yok; "Ertele" bunu sıfırlar). */
export async function sendManual(pub: PubRow, account: Account): Promise<void> {
  const { rowCount } = await db().query(
    `UPDATE publication SET status = 'manual_pending', manual_mode = true, manual_sent_at = now()
      WHERE id = $1 AND platform_post_id IS NULL AND manual_sent_at IS NULL`,
    [pub.id],
  );
  if (!rowCount) return; // zaten gönderilmiş ya da yayında
  try {
    await notifierFromEnv().sendManualPackage({
      publicationId: pub.id,
      handle: account.handle,
      videoPath: pub.local_path,
      caption: pub.caption,
      aiLabel: pub.ai_label,
    });
  } catch (e) {
    // Gönderilemediyse işaret geri alınır; iş yeniden denenince paket tekrar gider
    await db().query(`UPDATE publication SET manual_sent_at = NULL WHERE id = $1`, [pub.id]);
    throw e;
  }
}

export function manualHandler(boss: PgBoss): ManualHandler {
  return async (action, publicationId) => {
    const pub = await loadPublication(publicationId);
    if (pub.platform_post_id) return { ok: true, done: true, message: 'This post is already linked.' };
    if (pub.status !== 'manual_pending') return { ok: false, done: true, message: 'This publication is not waiting for a manual upload.' };

    if (action === 'yukledim') {
      await boss.send(MATCH_MANUAL, { publicationId, attempt: 1 }, { singletonKey: `${publicationId}:1` });
      return { ok: true, done: false, message: 'Looking for the post…' };
    }
    await db().query(`UPDATE publication SET manual_sent_at = NULL WHERE id = $1 AND platform_post_id IS NULL`, [publicationId]);
    await boss.send(PUBLISH, { publicationId }, { startAfter: POSTPONE_SEC, singletonKey: publicationId });
    return { ok: true, done: true, message: '⏰ It will be sent again in 1 hour.' };
  };
}

export function registerManualJobs(boss: PgBoss) {
  boss.work<{ publicationId: string; attempt: number }>(MATCH_MANUAL, async ([job]) => {
    const { publicationId, attempt } = job!.data;
    const pub = await loadPublication(publicationId);
    if (pub.platform_post_id) return;
    const account = await getAccount(pub.account_id);
    const notifier = notifierFromEnv();

    // Paketten 5 dk öncesine kadar bak (saat farkı payı)
    const since = new Date((pub.manual_sent_at ?? new Date()).getTime() - 5 * 60_000);
    const found = findManualUpload(await ig.recentMedia(account, 15), pub.caption, since);
    if (found) {
      const { rowCount } = await db().query(
        `UPDATE publication SET platform_post_id = $2, status = 'published', published_at = $3 WHERE id = $1 AND platform_post_id IS NULL`,
        [pub.id, found.id, found.timestamp],
      );
      if (rowCount) {
        await db().query(`UPDATE content SET state = 'published', updated_at = now() WHERE id = $1`, [pub.content_id]);
        await notifier.send(`✅ @${account.handle} post linked; metrics will be collected:\n${found.permalink}`);
      }
      return;
    }
    if (attempt < 2) {
      await boss.send(MATCH_MANUAL, { publicationId, attempt: attempt + 1 }, { startAfter: RETRY_AFTER_SEC, singletonKey: `${publicationId}:${attempt + 1}` });
      await notifier.send(`🔎 @${account.handle}: the post is not visible yet, checking again in 10 minutes.`);
      return;
    }
    await notifier.send(
      `⚠️ @${account.handle}: post not found. The first line of the caption must be unchanged and it must be a Reel. Check, then tap "Uploaded" again.`,
    );
  });
}
