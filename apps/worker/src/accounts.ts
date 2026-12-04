import type { Account } from '@ro/core';
import { db, decryptToken } from '@ro/db';

interface AccountRow {
  id: string;
  niche_id: string;
  platform: Account['platform'];
  platform_user_id: string;
  handle: string;
  token_enc: Buffer;
  token_expires_at: Date;
  timezone: string;
  publish_paused: boolean;
}

export function toAccount(r: AccountRow): Account {
  return {
    id: r.id,
    nicheId: r.niche_id,
    platform: r.platform,
    platformUserId: r.platform_user_id,
    handle: r.handle,
    accessToken: decryptToken(r.token_enc),
    tokenExpiresAt: r.token_expires_at,
    timezone: r.timezone,
    publishPaused: r.publish_paused,
  };
}

export async function getAccount(id: string): Promise<Account> {
  const { rows } = await db().query<AccountRow>('SELECT * FROM account WHERE id = $1', [id]);
  if (!rows[0]) throw new Error(`Account not found: ${id}`);
  return toAccount(rows[0]);
}

export async function allAccounts(): Promise<Account[]> {
  const { rows } = await db().query<AccountRow>('SELECT * FROM account');
  return rows.map(toAccount);
}
