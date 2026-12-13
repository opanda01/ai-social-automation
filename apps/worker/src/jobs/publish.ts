import type { PgBoss } from 'pg-boss';
import { db, killSwitchOn } from '@ro/db';
import { InstagramAdapter } from '@ro/publishers';
import { hostFromEnv, release, remember } from '@ro/storage';
import { getAccount } from '../accounts.js';
import { alert } from '../alerts.js';
import { loadPublication, type PubRow } from '../publications.js';
import { sendManual } from './manual.js';

export const PUBLISH = 'publish';
export const POLL_CONTAINER = 'poll-container';
export const KILL_WATCH = 'kill-izle';

const ig = new InstagramAdapter();
const MAX_POLLS = 5; // plan: dakikada bir, en çok 5 dakika

/** AI etiketi gereken video ve etiket API ile ayarlanamıyorsa → elle yayın paketi. */
export function needsManual(pub: Pick<PubRow, 'ai_label'>, aiLabelViaApi = ig.capabilities().aiLabelViaApi): boolean {
  return pub.ai_label && !aiLabelViaApi;
}

/** Kill switch açıkken bekletilen yayınları anahtar kapanınca kuyruğa geri alır (worker açılışında, dakikada bir ve Telegram `/resume` onayında). */
export async function requeueHeld(boss: PgBoss): Promise<number> {
  if (await killSwitchOn()) return 0;
  const { rows } = await db().query<{ id: string }>(`UPDATE publication SET status = 'scheduled' WHERE status = 'held' RETURNING id`);
  for (const r of rows) await boss.send(PUBLISH, { publicationId: r.id }, { singletonKey: r.id });
  return rows.length;
}

/**
 * Videoyu Instagram'ın çekebileceği bir adreste açar (VIDEO_HOST: tunel | s3).
 * Adres container sorgusu bitene kadar açık kalır (release). PUBLIC_VIDEO_BASE_URL elle verilmişse o kullanılır.
 */
async function openVideoUrl(pub: PubRow): Promise<string> {
  const base = process.env.PUBLIC_VIDEO_BASE_URL;
  if (base) return `${base}/${pub.video_key.replace(/^yerel:/, '')}`;
  const video = await hostFromEnv().open(pub.local_path, `yayin/${pub.id}.mp4`);
  remember(pub.id, video);
  return video.url;
}

export function registerPublishJobs(boss: PgBoss) {
  // Anahtar komut satırından kapatıldıysa bekleyenleri dakikada bir geri alır.
  boss.work(KILL_WATCH, async () => {
    const n = await requeueHeld(boss);
    if (n) await alert(`▶️ Kill switch is off: ${n} held publications queued again.`);
  });

  boss.work<{ publicationId: string }>(PUBLISH, async ([job]) => {
    const pub = await loadPublication(job!.data.publicationId);
    if (pub.platform_post_id) return; // zaten yayında: idempotent çıkış

    const account = await getAccount(pub.account_id);
    if (account.publishPaused) {
      await alert(`@${account.handle} is paused; ${pub.id} was not published`);
      return;
    }

    // Elle yayın: yayını kullanıcı yapar, bu yüzden kill switch (otomatik yayın durdurma) bunu engellemez.
    if (needsManual(pub)) {
      await sendManual(pub, account);
      return;
    }

    // Kill switch: hata fırlatma (gereksiz yeniden deneme olur); beklet ve bir kez uyar.
    if (await killSwitchOn()) {
      const { rowCount } = await db().query(`UPDATE publication SET status = 'held' WHERE id = $1 AND status <> 'held'`, [pub.id]);
      if (rowCount) await alert(`⏸ @${account.handle}: kill switch is on, publication held (${pub.id}). The worker queues it again when the switch is off.`);
      return;
    }

    // Container daha önce açıldıysa yeniden açma (yeniden çalıştırılabilir adım)
    if (!pub.container_id) {
      const videoUrl = await openVideoUrl(pub);
      const ref = await ig.publish(
        {
          id: pub.variant_id,
          contentId: pub.content_id,
          platform: 'instagram',
          videoUrl,
          caption: pub.caption,
          durationSec: Number(pub.duration_sec),
          width: pub.width,
          height: pub.height,
          aiLabel: pub.ai_label,
          approved: pub.approved_at !== null,
          trial: pub.is_trial ? { graduationStrategy: 'SS_PERFORMANCE' } : undefined,
        },
        account,
        pub.id,
      ).catch(async (e) => {
        await release(pub.id);
        throw e;
      });
      await db().query(`UPDATE publication SET container_id = $2, status = 'processing' WHERE id = $1`, [pub.id, ref.containerId]);
    }
    await boss.send(POLL_CONTAINER, { publicationId: pub.id, attempt: 1 }, { startAfter: 60 });
  });

  boss.work<{ publicationId: string; attempt: number }>(POLL_CONTAINER, async ([job]) => {
    const { publicationId, attempt } = job!.data;
    const pub = await loadPublication(publicationId);
    if (pub.platform_post_id) return;
    const account = await getAccount(pub.account_id);
    const ref = { platform: 'instagram' as const, containerId: pub.container_id! };
    const status = await ig.getStatus(ref, account);

    // Instagram videoyu çekmeyi bitirdi ya da vazgeçtik: adresi kapat
    if (status.state !== 'processing' || attempt >= MAX_POLLS) await release(publicationId);
    if (status.state === 'ready') {
      // Container hazır ama araya durdurma girdiyse yayınlama: beklet. Container kayıtlı kalır, açılınca aynısı yayınlanır.
      if (await killSwitchOn()) {
        const { rowCount } = await db().query(`UPDATE publication SET status = 'held' WHERE id = $1 AND status <> 'held'`, [pub.id]);
        if (rowCount) await alert(`⏸ @${account.handle}: kill switch is on, the ready video is held (${pub.id}).`);
        return;
      }
      const done = await ig.publishContainer(ref, account);
      await db().query(
        `UPDATE publication SET platform_post_id = $2, status = 'published', published_at = now() WHERE id = $1 AND platform_post_id IS NULL`,
        [pub.id, done.postId],
      );
      await db().query(`UPDATE content SET state = 'published', updated_at = now() WHERE id = $1`, [pub.content_id]);
      return;
    }
    if (status.state === 'processing' && attempt < MAX_POLLS) {
      await boss.send(POLL_CONTAINER, { publicationId, attempt: attempt + 1 }, { startAfter: 60 });
      return;
    }
    const reason = status.state === 'failed' ? status.reason : status.state === 'processing' ? 'not finished after 5 minutes' : status.state;
    await db().query(`UPDATE publication SET status = 'failed', error = $2 WHERE id = $1`, [pub.id, reason]);
    await alert(`Publishing failed @${account.handle}: ${reason}`);
  });
}
