import type pg from 'pg';
import { db } from '@ro/db';

type Q = Pick<pg.Pool, 'query'> | pg.PoolClient;

export interface PublicationRow {
  id: string;
  variantId: string;
  slug: string;
  title: string;
  status: string;
  scheduledAt: Date;
  error: string | null;
}

const SELECT = `SELECT p.id, p.variant_id AS "variantId", n.slug, c.script->>'title' AS title, p.status,
         p.scheduled_at AS "scheduledAt", left(p.error, 120) AS error
    FROM publication p
    JOIN account a ON a.id = p.account_id
    JOIN niche n ON n.id = a.niche_id
    JOIN variant v ON v.id = p.variant_id
    JOIN content c ON c.id = v.content_id`;

/** Henüz sonuçlanmamış yayınlar (en eskisi önce). */
export async function openPublications(q: Q = db()): Promise<PublicationRow[]> {
  const { rows } = await q.query(`${SELECT} WHERE p.status NOT IN ('published', 'failed', 'expired') ORDER BY p.scheduled_at`);
  return rows;
}

/** Yayın kimliği ya da video kimliği (baştan birkaç karakter yeter) → tek yayın. Birden çok eşleşirse hata. */
export async function findPublication(ref: string, q: Q = db()): Promise<PublicationRow> {
  if (!/^[0-9a-f-]{4,36}$/i.test(ref)) throw new Error(`Not a valid id: "${ref}"`);
  const { rows } = await q.query(`${SELECT} WHERE p.id::text LIKE $1 || '%' OR p.variant_id::text LIKE $1 || '%'`, [ref.toLowerCase()]);
  if (rows.length === 0) throw new Error(`Publication not found: ${ref}`);
  if (rows.length > 1) throw new Error(`"${ref}" matches ${rows.length} publications; type more characters.`);
  return rows[0];
}

/**
 * `needs_check` (belirsiz) yayını kullanıcının kararıyla çözer: Instagram'da video bulunduysa `postId` ile yayınlanmış sayılır,
 * bulunmadıysa `failed` olur. Yalnızca needs_check durumundaki kayda dokunur.
 */
export async function resolvePublication(publicationId: string, decision: { postId: string } | { failed: true }, q: Q = db()): Promise<'published' | 'failed'> {
  if ('postId' in decision) {
    if (!/^[0-9A-Za-z_-]{5,}$/.test(decision.postId)) throw new Error('Not a valid post id');
    const { rows } = await q.query(
      `UPDATE publication SET platform_post_id = $2, status = 'published', published_at = now(), error = NULL
        WHERE id = $1 AND status = 'needs_check' AND platform_post_id IS NULL RETURNING variant_id`,
      [publicationId, decision.postId],
    );
    if (!rows[0]) throw new Error('This publication is not in needs_check; nothing changed.');
    await q.query(`UPDATE content SET state = 'published', updated_at = now() WHERE id = (SELECT content_id FROM variant WHERE id = $1)`, [rows[0].variant_id]);
    return 'published';
  }
  const { rowCount } = await q.query(
    `UPDATE publication SET status = 'failed', error = 'checked by hand: not on Instagram' WHERE id = $1 AND status = 'needs_check'`,
    [publicationId],
  );
  if (!rowCount) throw new Error('This publication is not in needs_check; nothing changed.');
  return 'failed';
}
