import { db } from '@ro/db';

export interface PubRow {
  id: string;
  account_id: string;
  status: string;
  container_id: string | null;
  platform_post_id: string | null;
  is_trial: boolean;
  manual_sent_at: Date | null;
  video_key: string;
  local_path: string;
  caption: string;
  duration_sec: string;
  width: number;
  height: number;
  ai_label: boolean;
  approved_at: Date | null;
  variant_id: string;
  content_id: string;
}

export async function loadPublication(id: string): Promise<PubRow> {
  const { rows } = await db().query<PubRow>(
    `SELECT p.*, v.video_key, v.local_path, v.caption, v.duration_sec, v.width, v.height, v.ai_label, v.approved_at, v.content_id
       FROM publication p JOIN variant v ON v.id = p.variant_id WHERE p.id = $1`,
    [id],
  );
  if (!rows[0]) throw new Error(`Publication not found: ${id}`);
  return rows[0];
}
