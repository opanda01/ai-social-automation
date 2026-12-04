// Kullanım: npm run niches  → niches/*.yaml dosyalarını doğrular ve puana göre sıralar.
import { resolve } from 'node:path';
import { loadNiches, nicheScore } from './niche.js';

const dir = resolve(import.meta.dirname, '../../../niches');
const niches = loadNiches(dir).sort((a, b) => nicheScore(b) - nicheScore(a));

for (const n of niches) {
  console.log(
    `${String(nicheScore(n)).padStart(2)}/25  ${n.slug.padEnd(20)} ${n.status.padEnd(10)} ${n.language}  @${n.account.handle ?? '—'}`,
  );
}
