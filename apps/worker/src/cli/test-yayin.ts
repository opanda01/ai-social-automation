// Yol haritası Faz 3.1: AI etiketi API testi (tek seferlik, GERÇEK yayın yapar).
//   npm run test-yayin -- --nis psikoloji                 → yalnızca ne yapacağını anlatır
//   npm run test-yayin -- --nis psikoloji --onayliyorum   → yayınlar
// Video: renders/test-yayin.mp4 (seslendirmesiz; üret: npm run render:test-yayin -w @ro/video)
// Sonuç docs/ai-etiketi-testi.md dosyasına yazılır (token yazılmaz).
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { db } from '@ro/db';
import { checkFastStart, hostFromEnv } from '@ro/storage';
import { toAccount } from '../accounts.js';

const ROOT = resolve(import.meta.dirname, '../../../..');
const { values: a } = parseArgs({
  options: {
    nis: { type: 'string', default: 'psikoloji' },
    video: { type: 'string', default: 'renders/test-yayin.mp4' },
    aciklama: {
      type: 'string',
      default: 'Yakında: her gün bir psikoloji hikâyesi.\nTarihten kısa hikâyeler ve arkalarındaki bilim.\n\n#psikoloji #tarih',
    },
    onayliyorum: { type: 'boolean', default: false },
  },
});

const VERSION = process.env.IG_GRAPH_VERSION ?? 'v24.0';
const BASE = `https://graph.instagram.com/${VERSION}`;
const REPORT = join(ROOT, 'docs', 'ai-etiketi-testi.md');
const videoPath = resolve(ROOT, a.video!);

if (!existsSync(videoPath)) throw new Error(`Video yok: ${videoPath}. Önce: npm run render:test-yayin -w @ro/video`);
const fs = checkFastStart(videoPath);
if (!fs.ok) throw new Error(`Video Instagram şartına uymuyor (moov başta değil): ${fs.order.join(' → ')}`);

const { rows } = await db().query(
  `SELECT a.* FROM account a JOIN niche n ON n.id = a.niche_id WHERE n.slug = $1 AND a.platform = 'instagram'`,
  [a.nis],
);
if (!rows[0]) throw new Error(`${a.nis} nişine bağlı hesap yok. Önce: npm run hesap -- --nis ${a.nis}`);
const account = toAccount(rows[0]);

console.log(`Hesap: @${account.handle}\nVideo: ${a.video} (${fs.order.join(' → ')})\nAçıklama:\n  ${a.aciklama!.replace(/\n/g, '\n  ')}`);
console.log(`Parametreler: media_type=REELS, is_ai_generated=true, share_to_feed=true, video_url=<${hostFromEnv().kind}>`);
if (!a.onayliyorum) {
  console.log('\nBu bir GERÇEK yayındır ve hesapta görünür (sonra silinebilir). Yayınlamak için --onayliyorum ekleyin.');
  if (process.env.GLOBAL_PUBLISH_KILL_SWITCH === 'true') console.log('Not: kill switch açık; bu test komutu yalnızca --onayliyorum ile ondan muaf çalışır.');
  await db().end();
  process.exit(0);
}

const log: string[] = [];
const note = (s: string) => {
  console.log(s);
  log.push(s);
};
note(`## Deneme ${new Date().toISOString()} · @${account.handle}`);

const video = await hostFromEnv().open(videoPath, `test/${Date.now()}.mp4`);
let containerId = '';
try {
  const params = { media_type: 'REELS', video_url: video.url, caption: a.aciklama!, share_to_feed: 'true', is_ai_generated: 'true' };
  const c = await ig<{ id: string }>('POST', `/${account.platformUserId}/media`, params);
  note(`- Container isteği: \`${JSON.stringify({ ...params, video_url: '<geçici adres>' })}\``);
  note(`- Container cevabı: \`${JSON.stringify(c.body)}\` (HTTP ${c.status})`);
  if (!c.ok) throw new Error('Container açılamadı');
  containerId = c.body.id;

  // Durum: 15 sn'de bir, en çok 5 dk
  let state = '';
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 15_000));
    const s = await ig<{ status_code: string; status?: string }>('GET', `/${containerId}`, { fields: 'status_code,status' });
    state = s.body.status_code;
    process.stdout.write(`  durum: ${state}\r`);
    if (state !== 'IN_PROGRESS') {
      note(`- Container durumu: \`${JSON.stringify(s.body)}\` (${(i + 1) * 15} sn)`);
      break;
    }
  }
  if (state !== 'FINISHED') throw new Error(`Container hazır olmadı: ${state}`);
} finally {
  await video.close();
}

const p = await ig<{ id: string }>('POST', `/${account.platformUserId}/media_publish`, { creation_id: containerId });
note(`- Yayın cevabı: \`${JSON.stringify(p.body)}\` (HTTP ${p.status})`);
if (p.ok) {
  const m = await ig<Record<string, unknown>>('GET', `/${p.body.id}`, { fields: 'id,permalink,timestamp,media_product_type' });
  note(`- Gönderi: ${m.body.permalink ?? JSON.stringify(m.body)}`);
  // Etiket alanı okunabiliyor mu? (Dokümanda okuma alanı olarak geçmiyor; yalnızca deneniyor.)
  const l = await ig<Record<string, unknown>>('GET', `/${p.body.id}`, { fields: 'is_ai_generated' });
  note(`- is_ai_generated okuma denemesi: \`${JSON.stringify(l.body)}\` (HTTP ${l.status})`);
}
note('- Telefonda kontrol (kullanıcı doldurur): Reels\'in üstünde "AI bilgisi" etiketi görünüyor mu? → ☐ evet ☐ hayır');
note('');

if (!existsSync(REPORT)) writeFileSync(REPORT, '# AI etiketi API testi (yol haritası Faz 3.1)\n\nKomut: `npm run test-yayin -- --nis <niş> --onayliyorum`\n\n');
appendFileSync(REPORT, log.join('\n') + '\n');
console.log(`\nSonuç yazıldı: docs/ai-etiketi-testi.md`);
await db().end();

/** Graph isteği. Token yalnızca istekte; hiçbir yere yazılmaz. Hata fırlatmaz, cevabı döndürür. */
async function ig<T>(method: 'GET' | 'POST', path: string, params: Record<string, string>) {
  const body = new URLSearchParams({ ...params, access_token: account.accessToken });
  const res = method === 'GET' ? await fetch(`${BASE}${path}?${body}`) : await fetch(`${BASE}${path}`, { method: 'POST', body });
  const json = (await res.json().catch(() => ({}))) as T & { error?: unknown };
  return { ok: res.ok && !json.error, status: res.status, body: json };
}
