// Video adresini uçtan uca dener (Instagram'a hiçbir şey göndermez):
//   npm run video-adresi:dene -- out/psikoloji/<klasör>/video.mp4
// 1) moov atom başta mı (Instagram şartı) 2) adres açılıyor mu 3) internetten indirilen dosya diskteki ile aynı mı 4) kapatınca erişim kesiliyor mu
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { checkFastStart, hostFromEnv } from '../index.js';

const arg = process.argv[2];
if (!arg) throw new Error('Kullanım: npm run video-adresi:dene -- <video.mp4>');
const file = resolve(process.env.INIT_CWD ?? process.cwd(), arg);

const fs = checkFastStart(file);
console.log(`${fs.ok ? '✓' : '✗'} moov başta mı: ${fs.ok ? 'evet' : 'HAYIR'} (kutular: ${fs.order.join(' → ')})`);

const host = hostFromEnv();
const t0 = Date.now();
const video = await host.open(file, `deneme/${Date.now()}-${basename(file)}`);
console.log(`✓ adres açıldı (${host.kind}, ${((Date.now() - t0) / 1000).toFixed(1)} sn): ${new URL(video.url).host}`);

try {
  const r = await fetch(video.url);
  const body = Buffer.from(await r.arrayBuffer());
  const same = sha(body) === sha(readFileSync(file));
  console.log(`${r.ok && same ? '✓' : '✗'} internetten indirme: HTTP ${r.status}, ${r.headers.get('content-type')}, ${(body.length / 1e6).toFixed(1)} MB, dosya ${same ? 'aynı' : 'FARKLI'}`);
  const part = await fetch(video.url, { headers: { Range: 'bytes=0-99' } });
  console.log(`${part.status === 206 ? '✓' : '·'} parça isteği (Range): HTTP ${part.status}`);
} finally {
  await video.close();
}
const after = await fetch(video.url).then((r) => `HTTP ${r.status}`, () => 'ulaşılamıyor');
console.log(`✓ kapatıldı; adres artık: ${after}`);

function sha(b: Buffer) {
  return createHash('sha256').update(b).digest('hex');
}
