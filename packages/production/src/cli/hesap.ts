// Instagram hesabını bir nişe bağlar (token şifreli olarak account tablosuna yazılır).
//   npm run hesap -- --nis psikoloji          → token'ı gizli olarak sorar
//   npm run hesap -- --listele
// Token: Meta Developers → uygulama → "Instagram API with Instagram login" → hesabı ekle → "Generate token".
// Token ekrana basılmaz, loglanmaz; yalnızca TOKEN_ENC_KEY ile şifreli saklanır.
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { loadNiches } from '@ro/core';
import { db, encryptToken } from '@ro/db';
import { ROOT } from '@ro/tts';
import { repo } from '../index.js';

const { values: a } = parseArgs({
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
  console.log(rows.length ? 'Bağlı hesaplar:' : 'Bağlı hesap yok. Bağlamak için: npm run hesap -- --nis <niş>');
  for (const r of rows) {
    const days = Math.floor((r.token_expires_at.getTime() - Date.now()) / 86_400_000);
    console.log(`  ${r.slug.padEnd(20)} @${r.handle}  token: ${days} gün${r.publish_paused ? '  (yayın durduruldu)' : ''}`);
  }
  await db().end();
  process.exit(0);
}

const niche = loadNiches(join(ROOT, 'niches')).find((n) => n.slug === a.nis);
if (!niche) throw new Error(`Niş yok: ${a.nis}`);

const token = await askHidden(`@${niche.slug} için Instagram token'ını yapıştırın (ekranda görünmez): `);
if (!token) throw new Error('Token boş.');

// 1) Token geçerli mi, hangi hesaba ait?
const me = await ig<{ user_id: string; username: string; account_type?: string }>('/me', token, { fields: 'user_id,username,account_type' });
if (me.account_type && !['BUSINESS', 'MEDIA_CREATOR'].includes(me.account_type)) {
  throw new Error(`@${me.username} profesyonel hesap değil (${me.account_type}). Instagram'da İşletme veya İçerik Üretici hesabına geçin.`);
}
if (niche.account?.handle && niche.account.handle.replace(/^@/, '') !== me.username) {
  throw new Error(`Bu token @${me.username} hesabına ait, ama niches/${niche.slug}.yaml içinde @${niche.account.handle} yazıyor.`);
}

// 2) Yayın izni var mı? (yayın yapmaz; yalnızca günlük kotayı okur)
const limit = await ig<{ data: { quota_usage: number; config?: { quota_total: number } }[] }>(
  `/${me.user_id}/content_publishing_limit`,
  token,
  { fields: 'quota_usage,config' },
).catch((e: Error) => {
  throw new Error(`Yayın izni doğrulanamadı (instagram_business_content_publish izni ekli mi?): ${e.message}`);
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

console.log(`✓ @${me.username} → ${niche.slug} nişine bağlandı (${me.account_type ?? 'hesap türü okunamadı'}).`);
console.log(`  Yayın izni: var. Bugünkü kota: ${q?.quota_usage ?? 0}/${q?.config?.quota_total ?? '?'}`);
if (!niche.account?.handle) console.log(`  Not: niches/${niche.slug}.yaml içinde account.handle: "${me.username}" yazabilirsiniz.`);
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
