// Yol haritası Faz 3.1: AI etiketi API testi (tek seferlik, GERÇEK yayın yapar).
//   npm run test-yayin -- --nis psikoloji                 → yalnızca ne yapacağını anlatır
//   npm run test-yayin -- --nis psikoloji --onayliyorum   → yayınlar
// Video: renders/test-yayin.mp4 (seslendirmesiz; üret: npm run render:test-yayin -w @ro/video)
// Sonuç docs/ai-etiketi-testi.md dosyasına yazılır (token yazılmaz).
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { cliArgs } from '@ro/core';
import { db } from '@ro/db';
import { checkFastStart, hostFromEnv } from '@ro/storage';
import { toAccount } from '../accounts.js';

const ROOT = resolve(import.meta.dirname, '../../../..');
const { values: a } = parseArgs({
  args: cliArgs(),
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

if (!existsSync(videoPath)) throw new Error(`Video not found: ${videoPath}. First: npm run render:test-yayin -w @ro/video`);
const fs = checkFastStart(videoPath);
if (!fs.ok) throw new Error(`The video does not meet Instagram's requirement (moov atom not first): ${fs.order.join(' → ')}`);

const { rows } = await db().query(
  `SELECT a.* FROM account a JOIN niche n ON n.id = a.niche_id WHERE n.slug = $1 AND a.platform = 'instagram'`,
  [a.nis],
);
if (!rows[0]) throw new Error(`No account connected to niche ${a.nis}. First: npm run hesap -- --nis ${a.nis}`);
const account = toAccount(rows[0]);

console.log(`Account: @${account.handle}\nVideo: ${a.video} (${fs.order.join(' → ')})\nCaption:\n  ${a.aciklama!.replace(/\n/g, '\n  ')}`);
console.log(`Parametreler: media_type=REELS, is_ai_generated=true, share_to_feed=true, video_url=<${hostFromEnv().kind}>`);
if (!a.onayliyorum) {
  console.log('\nThis is a REAL post and will be visible on the account (you can delete it later). Add --onayliyorum (I approve) to publish.');
  if (process.env.GLOBAL_PUBLISH_KILL_SWITCH === 'true') console.log('Note: the kill switch is on; only this test command bypasses it, and only with --onayliyorum.');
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
  note(`- Container request: \`${JSON.stringify({ ...params, video_url: '<temporary url>' })}\``);
  note(`- Container response: \`${JSON.stringify(c.body)}\` (HTTP ${c.status})`);
  if (!c.ok) throw new Error('Could not create the container');
  containerId = c.body.id;

  // Durum: 15 sn'de bir, en çok 5 dk
  let state = '';
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 15_000));
    const s = await ig<{ status_code: string; status?: string }>('GET', `/${containerId}`, { fields: 'status_code,status' });
    state = s.body.status_code;
    process.stdout.write(`  durum: ${state}\r`);
    if (state !== 'IN_PROGRESS') {
      note(`- Container status: \`${JSON.stringify(s.body)}\` (${(i + 1) * 15} s)`);
      break;
    }
  }
  if (state !== 'FINISHED') throw new Error(`Container did not become ready: ${state}`);
} finally {
  await video.close();
}

const p = await ig<{ id: string }>('POST', `/${account.platformUserId}/media_publish`, { creation_id: containerId });
note(`- Publish response: \`${JSON.stringify(p.body)}\` (HTTP ${p.status})`);
if (p.ok) {
  const m = await ig<Record<string, unknown>>('GET', `/${p.body.id}`, { fields: 'id,permalink,timestamp,media_product_type' });
  note(`- Post: ${m.body.permalink ?? JSON.stringify(m.body)}`);
  // Etiket alanı okunabiliyor mu? (Dokümanda okuma alanı olarak geçmiyor; yalnızca deneniyor.)
  const l = await ig<Record<string, unknown>>('GET', `/${p.body.id}`, { fields: 'is_ai_generated' });
  note(`- is_ai_generated okuma denemesi: \`${JSON.stringify(l.body)}\` (HTTP ${l.status})`);
}
note('- Check on the phone (you fill this in): is the "AI info" label shown on the Reel? → ☐ yes ☐ no');
note('');

if (!existsSync(REPORT)) writeFileSync(REPORT, '# AI label API test\n\nCommand: `npm run test-yayin -- --nis <niche> --onayliyorum`\n\n');
appendFileSync(REPORT, log.join('\n') + '\n');
console.log(`\nResult written to docs/ai-etiketi-testi.md`);
await db().end();

/** Graph isteği. Token yalnızca istekte; hiçbir yere yazılmaz. Hata fırlatmaz, cevabı döndürür. */
async function ig<T>(method: 'GET' | 'POST', path: string, params: Record<string, string>) {
  const body = new URLSearchParams({ ...params, access_token: account.accessToken });
  const res = method === 'GET' ? await fetch(`${BASE}${path}?${body}`) : await fetch(`${BASE}${path}`, { method: 'POST', body });
  const json = (await res.json().catch(() => ({}))) as T & { error?: unknown };
  return { ok: res.ok && !json.error, status: res.status, body: json };
}
