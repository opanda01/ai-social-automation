// Instagram hesabını bir nişe bağlar (token şifreli olarak account tablosuna yazılır).
//   npm run hesap -- --nis psikoloji          → token'ı gizli olarak sorar
//   npm run hesap -- --listele
// Token: Meta Developers → uygulama → "Instagram API with Instagram login" → hesabı ekle → "Generate token".
// Token ekrana basılmaz, loglanmaz; yalnızca TOKEN_ENC_KEY ile şifreli saklanır.
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { cliArgs } from '@ro/core';
import { loadNiches } from '@ro/core';
import { db, encryptToken } from '@ro/db';
import { ROOT } from '@ro/tts';
import { repo } from '../index.js';

const { values: a } = parseArgs({
  args: cliArgs(),
  options: {
    nis: { type: 'string' },
    listele: { type: 'boolean', default: false },
  },
});

const VERSION = process.env.IG_GRAPH_VERSION ?? 'v24.0';
const BASE = `https://graph.instagram.com/${VERSION}`;
/** "Generate token" ile alınan token uzun ömürlüdür (60 gün). Güvenli tarafta kalmak için 59 gün sayılır; günlük iş yeniler. */
const TOKEN_DAYS = 59;

if (a.listele || !a.nis) {
  const { rows } = await db().query<{ slug: string; handle: string; token_expires_at: Date; publish_paused: boolean }>(
    `SELECT n.slug, a.handle, a.token_expires_at, a.publish_paused FROM account a JOIN niche n ON n.id=a.niche_id ORDER BY n.slug`,
  );
  console.log(rows.length ? 'Connected accounts:' : 'No account connected. To connect: npm run hesap -- --nis <niche>');
  for (const r of rows) {
    const days = Math.floor((r.token_expires_at.getTime() - Date.now()) / 86_400_000);
    console.log(`  ${r.slug.padEnd(20)} @${r.handle}  token: ${days} days${r.publish_paused ? '  (publishing paused)' : ''}`);
  }
  await db().end();
  process.exit(0);
}

const niche = loadNiches(join(ROOT, 'niches')).find((n) => n.slug === a.nis);
if (!niche) throw new Error(`Unknown niche: ${a.nis}`);

const token = await askHidden(`Paste the Instagram token for ${niche.slug} (input is hidden): `);
if (!token) throw new Error('Empty token.');

// 1) Token geçerli mi, hangi hesaba ait?
const me = await ig<{ user_id: string; username: string; account_type?: string }>('/me', token, { fields: 'user_id,username,account_type' });
if (me.account_type && !['BUSINESS', 'MEDIA_CREATOR'].includes(me.account_type)) {
  throw new Error(`@${me.username} is not a professional account (${me.account_type}). Switch to a Business or Creator account in Instagram.`);
}
if (niche.account?.handle && niche.account.handle.replace(/^@/, '') !== me.username) {
  throw new Error(`This token belongs to @${me.username}, but niches/${niche.slug}.yaml says @${niche.account.handle}.`);
}

// 2) Yayın izni var mı? (yayın yapmaz; yalnızca günlük kotayı okur)
const limit = await ig<{ data: { quota_usage: number; config?: { quota_total: number } }[] }>(
  `/${me.user_id}/content_publishing_limit`,
  token,
  { fields: 'quota_usage,config' },
).catch((e: Error) => {
  throw new Error(`Could not verify publish permission (is instagram_business_content_publish added?): ${e.message}`);
});
const q = limit.data[0];

// 3) Kaydet
const nicheId = (await repo.syncNiches([niche])).get(niche.slug)!;
await db().query(
  `INSERT INTO account (niche_id, platform, platform_user_id, handle, token_enc, token_expires_at)
   VALUES ($1, 'instagram', $2, $3, $4, now() + make_interval(days => $5))
   ON CONFLICT (niche_id, platform) DO UPDATE
     SET platform_user_id=$2, handle=$3, token_enc=$4, token_expires_at=now() + make_interval(days => $5)`,
  [nicheId, me.user_id, me.username, encryptToken(token), TOKEN_DAYS],
);

console.log(`✓ @${me.username} connected to niche ${niche.slug} (${me.account_type ?? 'account type unknown'}).`);
console.log(`  Publish permission: OK. Quota used today: ${q?.quota_usage ?? 0}/${q?.config?.quota_total ?? '?'}`);
if (!niche.account?.handle) console.log(`  Tip: set account.handle: "${me.username}" in niches/${niche.slug}.yaml.`);
await db().end();

async function ig<T>(path: string, token: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`${BASE}${path}?${new URLSearchParams({ ...params, access_token: token })}`);
  const json = (await res.json()) as T & { error?: { message: string } };
  if (!res.ok || json.error) throw new Error(json.error?.message ?? `HTTP ${res.status}`);
  return json;
}

/** Terminalde yazılanı göstermeden bir satır okur. */
function askHidden(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    process.stdout.write(prompt);
    out._writeToOutput = () => {}; // yazılan karakterleri gösterme
    rl.question('', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer.trim());
    });
  });
}
