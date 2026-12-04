import { assertTransition, loadNiches, type ContentState } from '@ro/core';
import { db } from '@ro/db';
import type { Script } from '@ro/pipeline/script';
import { join } from 'node:path';
import { ROOT } from '@ro/tts';
import type { Decision } from './notify.js';
import { localDate, nextSlot } from './plan.js';

export interface DecisionResult {
  ok: boolean;
  /** İnsan için tek satır sonuç (Telegram'a / konsola yazılır). */
  message: string;
  publication?: { id: string; scheduledAt: Date };
}

/** Yayın kuyruğuna ekleme (worker'da pg-boss.send). Komut satırında verilmezse yalnızca kayıt açılır. */
export type EnqueuePublish = (publicationId: string, startAfter: Date) => Promise<void>;

/**
 * Onay/red kararı. Tek işlem (transaction) içinde ve kilitli: iki kez tıklama ikinci kararı yazmaz.
 * Onayda yayın ancak şu koşullarla planlanır (§10.2 adım 6-7, §9):
 *  - otomatik kontrollerin hepsi geçti
 *  - ses lisansı yayına uygun (voice.publishable)
 *  - nişe bağlı Instagram hesabı var
 * Eksik varsa onay kaydedilir ama yayın planlanmaz; sebep mesajda yazar.
 */
export async function applyDecision(variantId: string, decision: Decision, by: string, note?: string, enqueue?: EnqueuePublish): Promise<DecisionResult> {
  const client = await db().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{
      content_id: string;
      state: ContentState;
      approved_at: Date | null;
      rejected_at: Date | null;
      checks: { ok?: boolean };
      script: Script;
      niche_id: string;
      slug: string;
    }>(
      `SELECT v.content_id, c.state, v.approved_at, v.rejected_at, v.checks, c.script, i.niche_id, n.slug
         FROM variant v JOIN content c ON c.id=v.content_id JOIN idea i ON i.id=c.idea_id JOIN niche n ON n.id=i.niche_id
        WHERE v.id=$1 FOR UPDATE OF v, c`,
      [variantId],
    );
    const r = rows[0];
    if (!r) {
      await client.query('ROLLBACK');
      return { ok: false, message: `Video not found: ${variantId}` };
    }
    if (r.approved_at || r.rejected_at) {
      await client.query('ROLLBACK');
      return { ok: false, message: `This video was already decided (${r.approved_at ? 'approved' : 'rejected'}).` };
    }

    if (decision === 'red') {
      assertTransition(r.state, 'rejected');
      await client.query(`UPDATE variant SET rejected_at=now(), review_note=$2, approved_by=$3 WHERE id=$1`, [variantId, note ?? null, by]);
      await client.query(`UPDATE content SET state='rejected', updated_at=now() WHERE id=$1`, [r.content_id]);
      await client.query('COMMIT');
      return { ok: true, message: `❌ Rejected: "${r.script.title}". It will not be published.` };
    }

    assertTransition(r.state, 'approved');
    await client.query(`UPDATE variant SET approved_at=now(), approved_by=$2, review_note=$3 WHERE id=$1`, [variantId, by, note ?? null]);
    await client.query(`UPDATE content SET state='approved', updated_at=now() WHERE id=$1`, [r.content_id]);

    const blockers: string[] = [];
    if (r.checks?.ok === false) blockers.push('some automatic checks failed');
    if (!r.script.voice) blockers.push('the video has no voice track');
    else if (!r.script.voice.publishable) blockers.push(`the voice license does not allow publishing (${r.script.voice.license})`);
    const { rows: acc } = await client.query<{ id: string; publish_paused: boolean }>(
      `SELECT id, publish_paused FROM account WHERE niche_id=$1 AND platform='instagram'`,
      [r.niche_id],
    );
    if (!acc[0]) blockers.push('no Instagram account is connected to this niche');
    else if (acc[0].publish_paused) blockers.push('the account is paused (publish_paused)');

    if (blockers.length) {
      await client.query('COMMIT');
      return { ok: true, message: `✅ Approved: "${r.script.title}". Not scheduled: ${blockers.join('; ')}.` };
    }

    // Sıradaki boş saat (günde postsPerDay yayın)
    const niche = loadNiches(join(ROOT, 'niches')).find((n) => n.slug === r.slug)!;
    const { rows: pubs } = await client.query<{ scheduled_at: Date }>(
      `SELECT scheduled_at FROM publication WHERE account_id=$1 AND scheduled_at > now() - interval '1 day' AND status <> 'failed'`,
      [acc[0]!.id],
    );
    const taken: Record<string, number> = {};
    for (const p of pubs) {
      const d = localDate(p.scheduled_at, niche.timezone);
      taken[d] = (taken[d] ?? 0) + 1;
    }
    const at = nextSlot(niche.schedule, niche.timezone, new Date(), taken);
    const { rows: pub } = await client.query<{ id: string }>(
      `INSERT INTO publication (variant_id, account_id, scheduled_at, idempotency_key)
       VALUES ($1,$2,$3,$4) ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
      [variantId, acc[0]!.id, at, `yayin:${variantId}`],
    );
    assertTransition('approved', 'scheduled');
    await client.query(`UPDATE content SET state='scheduled', updated_at=now() WHERE id=$1`, [r.content_id]);
    await client.query('COMMIT');
    if (pub[0] && enqueue) await enqueue(pub[0].id, at);
    const when = at.toLocaleString('tr-TR', { timeZone: niche.timezone, dateStyle: 'medium', timeStyle: 'short' });
    return { ok: true, message: `✅ Approved and scheduled for ${when}: "${r.script.title}".`, publication: pub[0] ? { id: pub[0].id, scheduledAt: at } : undefined };
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
