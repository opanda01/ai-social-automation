import type pg from 'pg';
import type { ContentState, Niche } from '@ro/core';
import { db } from '@ro/db';
import { SIMILARITY_LIMIT, maxSimilarity } from './similarity.js';

type Q = Pick<pg.Pool, 'query'> | pg.PoolClient;

/** niches/*.yaml → niche tablosu (slug üzerinden upsert). Dönen: slug → id. */
export async function syncNiches(niches: Niche[], q: Q = db()): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const n of niches) {
    const { rows } = await q.query<{ id: string }>(
      `INSERT INTO niche (slug, name, language, voice, brand_rules, status, monthly_budget_usd)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (slug) DO UPDATE SET name=$2, language=$3, voice=$4, brand_rules=$5, status=$6, monthly_budget_usd=$7
       RETURNING id`,
      [n.slug, n.name, n.language, n.voice, { ...n.brand, redLines: n.redLines }, n.status, n.budget.monthlyUsd],
    );
    ids.set(n.slug, rows[0]!.id);
  }
  return ids;
}

/* ---------------------------------- Konular ---------------------------------- */

export interface Idea {
  id: string;
  title: string;
}

/**
 * Konu ekler. Mevcut konulara ve son 30 içeriğin başlığına benzerliği eşiği (0,85) geçerse
 * "rejected_similar" olarak kaydedilir (tekrarı engellemek için kayıt tutulur).
 */
export async function addIdea(nicheId: string, title: string, source = 'manual', q: Q = db()) {
  const { rows: existing } = await q.query<{ title: string }>(
    `SELECT title FROM idea WHERE niche_id=$1 AND status <> 'rejected_similar'
     UNION ALL SELECT c.script->>'title' FROM content c JOIN idea i ON i.id=c.idea_id WHERE i.niche_id=$1`,
    [nicheId],
  );
  const sim = maxSimilarity(title, existing.map((r) => r.title));
  const status = sim.score >= SIMILARITY_LIMIT ? 'rejected_similar' : 'new';
  const { rowCount } = await q.query(`INSERT INTO idea (niche_id, title, source, status) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [nicheId, title.trim(), source, status]);
  return { added: rowCount === 1, status: rowCount === 1 ? status : 'zaten-var', similarTo: sim.match, score: sim.score };
}

/** Sıradaki kullanılmamış konu; aynı anda iki iş aynı konuyu almasın diye kilitlenir. */
export async function takeIdea(nicheId: string, q: Q): Promise<Idea | null> {
  const { rows } = await q.query<Idea>(
    `UPDATE idea SET status='selected', used_at=now() WHERE id = (
       SELECT id FROM idea WHERE niche_id=$1 AND status='new' ORDER BY created_at, title LIMIT 1 FOR UPDATE SKIP LOCKED
     ) RETURNING id, title`,
    [nicheId],
  );
  return rows[0] ?? null;
}

export async function ideaStock(nicheId: string, q: Q = db()): Promise<number> {
  const { rows } = await q.query<{ n: string }>(`SELECT count(*) n FROM idea WHERE niche_id=$1 AND status='new'`, [nicheId]);
  return Number(rows[0]!.n);
}

/* ------------------------------ Senaryo havuzu (Faz 5) ------------------------------ */

export type PoolAddResult =
  | { status: 'eklendi' | 'konuya-eklendi' | 'guncellendi' }
  | { status: 'reddedildi'; reason: string };

/**
 * Havuza senaryo ekler. Konu listede varsa (ör. konular/psikoloji.txt'ten) senaryo o konuya bağlanır;
 * yoksa yeni konu açılır ve benzerlik kontrolünden geçer (≥ 0,85 → ret). Kullanılmış konuya senaryo eklenmez.
 */
export async function addPoolScript(nicheId: string, title: string, script: unknown, note: unknown, file: string, q: Q = db()): Promise<PoolAddResult> {
  const { rows } = await q.query<{ id: string; status: string; script: unknown }>(
    `SELECT id, status, script FROM idea WHERE niche_id=$1 AND lower(title)=lower($2)`,
    [nicheId, title.trim()],
  );
  const row = rows[0];
  if (row) {
    if (row.status !== 'new') return { status: 'reddedildi', reason: `topic already ${row.status === 'rejected_similar' ? 'rejected as too similar' : 'used'}` };
    await q.query(`UPDATE idea SET script=$2, script_note=$3, script_file=$4 WHERE id=$1`, [row.id, script, note, file]);
    return { status: row.script ? 'guncellendi' : 'konuya-eklendi' };
  }
  const r = await addIdea(nicheId, title, 'havuz', q);
  if (r.status === 'rejected_similar') return { status: 'reddedildi', reason: `too similar to "${r.similarTo}" (${(r.score * 100).toFixed(0)}%)` };
  await q.query(`UPDATE idea SET script=$3, script_note=$4, script_file=$5 WHERE niche_id=$1 AND lower(title)=lower($2)`, [nicheId, title.trim(), script, note, file]);
  return { status: 'eklendi' };
}

export interface PoolIdea extends Idea {
  script: unknown;
  script_file: string | null;
}

/** Havuzdan sıradaki senaryo: tercih edilen format önce, sonra en eskisi. Kilitlenir (iki iş aynısını almasın). */
export async function takePoolIdea(nicheId: string, preferFormat: string | null, q: Q): Promise<PoolIdea | null> {
  const { rows } = await q.query<PoolIdea>(
    `UPDATE idea SET status='selected', used_at=now() WHERE id = (
       SELECT id FROM idea WHERE niche_id=$1 AND status='new' AND script IS NOT NULL
        ORDER BY (script->>'formatId' IS NOT DISTINCT FROM $2) DESC, created_at, title LIMIT 1 FOR UPDATE SKIP LOCKED
     ) RETURNING id, title, script, script_file`,
    [nicheId, preferFormat],
  );
  return rows[0] ?? null;
}

/** Yeniden denemede: aynı konunun havuz senaryosu. */
export async function ideaScript(ideaId: string, q: Q = db()): Promise<unknown | null> {
  const { rows } = await q.query<{ script: unknown }>(`SELECT script FROM idea WHERE id=$1`, [ideaId]);
  return rows[0]?.script ?? null;
}

export async function poolStock(nicheId: string, q: Q = db()): Promise<{ total: number; byFormat: Record<string, number> }> {
  const { rows } = await q.query<{ f: string; n: string }>(
    `SELECT script->>'formatId' f, count(*) n FROM idea WHERE niche_id=$1 AND status='new' AND script IS NOT NULL GROUP BY 1`,
    [nicheId],
  );
  const byFormat = Object.fromEntries(rows.map((r) => [r.f, Number(r.n)]));
  return { total: rows.reduce((t, r) => t + Number(r.n), 0), byFormat };
}

/* ------------------------- Kodla üretilen bulmacalar (Faz 6) ------------------------- */

/** Üreteç konusu: başlık videonun kimliğidir (aynı başlık varsa o satır kullanılır). Konu stoğundan düşmez. */
export async function generatedIdea(nicheId: string, title: string, q: Q = db()): Promise<Idea> {
  const { rows } = await q.query<Idea>(
    `INSERT INTO idea (niche_id, title, source, status, used_at) VALUES ($1, $2, 'uretec', 'selected', now())
     ON CONFLICT (niche_id, lower(title)) DO UPDATE SET used_at = now()
     RETURNING id, title`,
    [nicheId, title],
  );
  return rows[0]!;
}

/** Görülen bulmacalar. excludeContentId: aynı günün yeniden denemesinde o videonun kendi bulmacaları sayılmaz (aynı video yeniden üretilsin). */
export async function seenPuzzles(nicheId: string, excludeContentId: string | null = null, q: Q = db()): Promise<Set<string>> {
  const { rows } = await q.query<{ hash: string }>(
    `SELECT hash FROM puzzle_seen WHERE niche_id=$1 AND content_id IS DISTINCT FROM $2`,
    [nicheId, excludeContentId],
  );
  return new Set(rows.map((r) => r.hash));
}

export async function markPuzzlesSeen(nicheId: string, hashes: string[], contentId: string, q: Q = db()) {
  for (const h of hashes) {
    await q.query(`INSERT INTO puzzle_seen (niche_id, hash, content_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [nicheId, h, contentId]);
  }
}

export async function listIdeas(nicheId: string, q: Q = db()) {
  const { rows } = await q.query<{ title: string; status: string; created_at: Date }>(`SELECT title, status, created_at FROM idea WHERE niche_id=$1 ORDER BY created_at, title`, [nicheId]);
  return rows;
}

/* --------------------------------- İçerikler --------------------------------- */

export interface ContentRow {
  id: string;
  idea_id: string;
  state: ContentState;
  format_id: string;
  script: unknown;
}

export async function contentByRunKey(runKey: string, q: Q = db()): Promise<(ContentRow & { idea_title: string }) | null> {
  const { rows } = await q.query<ContentRow & { idea_title: string }>(
    `SELECT c.id, c.idea_id, c.state, c.format_id, c.script, i.title idea_title FROM content c JOIN idea i ON i.id=c.idea_id WHERE c.run_key=$1`,
    [runKey],
  );
  return rows[0] ?? null;
}

/** Nişin bir önceki günde ürettiği format (format dönüşümü için). Bugünün kaydı ve başarısızlar sayılmaz. */
export async function lastFormat(nicheId: string, todayRunKey: string, q: Q = db()): Promise<string | null> {
  const { rows } = await q.query<{ format_id: string }>(
    `SELECT c.format_id FROM content c JOIN idea i ON i.id=c.idea_id WHERE i.niche_id=$1 AND c.state <> 'failed' AND c.run_key IS DISTINCT FROM $2 ORDER BY c.created_at DESC LIMIT 1`,
    [nicheId, todayRunKey],
  );
  return rows[0]?.format_id ?? null;
}

/** Son 30 içeriğin başlık + fikri (benzerlik kontrolü için). */
export async function recentTexts(nicheId: string, excludeId: string, q: Q = db()): Promise<string[]> {
  const { rows } = await q.query<{ t: string }>(
    `SELECT concat_ws(' ', c.script->>'title', c.script->>'singleIdea') t FROM content c JOIN idea i ON i.id=c.idea_id
     WHERE i.niche_id=$1 AND c.id <> $2 AND c.state NOT IN ('failed','rejected') ORDER BY c.created_at DESC LIMIT 30`,
    [nicheId, excludeId],
  );
  return rows.map((r) => r.t);
}

export async function createContent(
  v: { ideaId: string; runKey: string; formatId: string; hookType: string; promptVersion: string; script: unknown; costUsd: number },
  q: Q = db(),
): Promise<string> {
  const { rows } = await q.query<{ id: string }>(
    `INSERT INTO content (idea_id, run_key, format_id, hook_type, prompt_version, script, cost_usd, state)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'draft') RETURNING id`,
    [v.ideaId, v.runKey, v.formatId, v.hookType, v.promptVersion, v.script, v.costUsd],
  );
  return rows[0]!.id;
}

/** Başarısız günün içeriğini yeniden kullan (aynı run_key → ikinci içerik oluşmaz). */
export async function resetContent(
  id: string,
  v: { formatId: string; hookType: string; promptVersion: string; script: unknown; costUsd: number },
  q: Q = db(),
) {
  await q.query(
    `UPDATE content SET state='draft', error=NULL, format_id=$2, hook_type=$3, prompt_version=$4, script=$5, cost_usd=cost_usd+$6, updated_at=now() WHERE id=$1`,
    [id, v.formatId, v.hookType, v.promptVersion, v.script, v.costUsd],
  );
  await q.query(`DELETE FROM variant WHERE content_id=$1 AND approved_at IS NULL`, [id]);
}

export async function setState(id: string, state: ContentState, extra: { script?: unknown; error?: string | null } = {}, q: Q = db()) {
  await q.query(
    `UPDATE content SET state=$2, script=COALESCE($3, script), error=$4, updated_at=now() WHERE id=$1`,
    [id, state, extra.script ?? null, extra.error ?? null],
  );
}

export async function costEvent(nicheId: string, contentId: string | null, kind: string, usd: number, meta: object, q: Q = db()) {
  if (usd <= 0 && kind !== 'llm') return;
  await q.query(`INSERT INTO cost_event (niche_id, content_id, kind, usd, meta) VALUES ($1,$2,$3,$4,$5)`, [nicheId, contentId, kind, usd, meta]);
}

export async function createVariant(
  v: { contentId: string; videoKey: string; localPath: string; caption: string; durationSec: number; width: number; height: number; aiLabel: boolean; checks: unknown; costUsd: number },
  q: Q = db(),
): Promise<string> {
  const { rows } = await q.query<{ id: string }>(
    `INSERT INTO variant (content_id, video_key, local_path, caption, duration_sec, width, height, ai_label, checks, cost_usd)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [v.contentId, v.videoKey, v.localPath, v.caption, v.durationSec, v.width, v.height, v.aiLabel, v.checks, v.costUsd],
  );
  return rows[0]!.id;
}

export async function setReviewMessage(variantId: string, messageId: number | null, q: Q = db()) {
  await q.query(`UPDATE variant SET review_message_id=$2 WHERE id=$1`, [variantId, messageId]);
}

/* ------------------------------------ kv ------------------------------------ */

export async function kvGet<T>(key: string, q: Q = db()): Promise<T | null> {
  const { rows } = await q.query<{ value: T }>(`SELECT value FROM kv WHERE key=$1`, [key]);
  return rows[0]?.value ?? null;
}

export async function kvSet(key: string, value: unknown, q: Q = db()) {
  await q.query(`INSERT INTO kv (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=now()`, [key, JSON.stringify(value)]);
}

/** İçeriğin en son yayınlandığı yerel gün (YYYY-MM-DD); yayını yoksa null. Erken üretilmiş videoların bugünün anahtarını doldurmasını ayırt etmek için. */
export async function lastPublishedDay(contentId: string, timezone: string, q: Q = db()): Promise<string | null> {
  const { rows } = await q.query<{ day: string }>(
    `SELECT to_char(p.published_at AT TIME ZONE $2, 'YYYY-MM-DD') AS day FROM publication p JOIN variant v ON v.id = p.variant_id
     WHERE v.content_id = $1 AND p.published_at IS NOT NULL ORDER BY p.published_at DESC LIMIT 1`,
    [contentId, timezone],
  );
  return rows[0]?.day ?? null;
}
