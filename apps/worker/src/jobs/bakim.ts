import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, createWriteStream } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import type { PgBoss } from 'pg-boss';
import { ROOT } from '@ro/tts';
import { alert } from '../alerts.js';

export const BAKIM = 'gece-bakim';
export const SABAH = 'sabah-mesaji';

const GUN = 86_400_000;
const KALAN = new Set(['video.mp4', 'rapor.json', 'kapak.png', 'senaryo.json']); // temizlikte silinmez

/** 8.5: 30 günden eski üretim klasörlerinde yalnızca ara dosyaları (wav, sesli.json…) siler. */
export function temizle(kok: string, gun = 30, simdi = Date.now()): number {
  let silinen = 0;
  const gez = (dir: string, derinlik: number) => {
    if (!existsSync(dir)) return;
    for (const ad of readdirSync(dir)) {
      const yol = join(dir, ad);
      const st = statSync(yol);
      if (st.isDirectory()) {
        if (derinlik < 3) gez(yol, derinlik + 1);
      } else if (derinlik >= 2 && simdi - st.mtimeMs > gun * GUN && !KALAN.has(ad) && /\.(wav|json|mp3)$/.test(ad)) {
        rmSync(yol);
        silinen++;
      }
    }
  };
  gez(kok, 0);
  return silinen;
}

/**
 * Yedeğin ikinci kopyası: `YEDEK_KOPYA_DIZINI` doluysa dosya oraya da kopyalanır (disk giderse yedek de gitmesin), orada da son 14 gün tutulur.
 * Boşsa atlanır (null). Yedek tokenları şifreli içerir ama kişisel veridir: dizin güvenilir bir yerde olmalı.
 */
export function copyBackup(file: string, targetDir: string | undefined, now = Date.now()): string | null {
  const target = targetDir?.trim();
  if (!target) return null;
  const dir = resolve(target);
  if (dir === resolve(join(ROOT, 'yedek'))) throw new Error('YEDEK_KOPYA_DIZINI must not be the main backup folder');
  mkdirSync(dir, { recursive: true });
  const copy = join(dir, basename(file));
  copyFileSync(file, copy);
  if (statSync(copy).size !== statSync(file).size) throw new Error('The backup copy is incomplete (size differs)');
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (/^reels-.*\.sql$/.test(name) && now - statSync(path).mtimeMs > 14 * GUN) rmSync(path);
  }
  return copy;
}

/** Son 24 saatte yedek alınmamış mı? (bilgisayar 03:30'da uyuyorduysa gece işi kaçar) */
export function backupMissing(dir: string, now = Date.now()): boolean {
  if (!existsSync(dir)) return true;
  return !readdirSync(dir).some((name) => /^reels-.*\.sql$/.test(name) && now - statSync(join(dir, name)).mtimeMs < GUN);
}

/** 8.4: docker içindeki postgres'ten pg_dump alır, yedek/ klasörüne yazar, son 14 günü tutar. */
export async function yedekAl(): Promise<string> {
  const dir = join(ROOT, 'yedek');
  mkdirSync(dir, { recursive: true });
  const dosya = join(dir, `reels-${new Date().toISOString().slice(0, 10)}.sql`);
  try {
  await new Promise<void>((ok, hata) => {
    const p = spawn('docker', ['compose', 'exec', '-T', 'postgres', 'pg_dump', '-U', 'ro', '-d', 'reels'], { cwd: ROOT });
    const out = createWriteStream(dosya);
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.stdout.pipe(out);
    p.on('error', hata);
    p.on('close', (kod) => (kod === 0 ? ok() : hata(new Error(`pg_dump kod ${kod}: ${err.slice(0, 300)}`))));
  });
  if (statSync(dosya).size < 1000) throw new Error('The backup file looks empty');
  } catch (e) {
    rmSync(dosya, { force: true }); // yarım/boş yedek kalmasın
    throw e;
  }
  for (const ad of readdirSync(dir)) {
    const yol = join(dir, ad);
    if (/^reels-.*\.sql$/.test(ad) && Date.now() - statSync(yol).mtimeMs > 14 * GUN) rmSync(yol);
  }
  // İkinci kopya başarısız olursa asıl yedek geçerli kalır; hatayı çağıran uyarıya çevirir
  try {
    copyBackup(dosya, process.env.YEDEK_KOPYA_DIZINI);
  } catch (e) {
    throw new Error(`the backup was taken but the second copy failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  return dosya;
}

export async function registerMaintenanceJobs(boss: PgBoss) {
  // Telafi: worker açılınca yedek eskiyse hemen al; açılışı bekletmesin
  if (backupMissing(join(ROOT, 'yedek'))) {
    void yedekAl()
      .then((file) => console.log(`Missed backup taken: ${file}`))
      .catch((e) => alert(`🧹 Backup failed: ${e instanceof Error ? e.message : String(e)}`));
  }
  await boss.createQueue(BAKIM);
  await boss.createQueue(SABAH);
  const tz = 'Europe/Istanbul';

  boss.work(BAKIM, async () => {
    const notlar: string[] = [];
    try {
      await yedekAl();
    } catch (e) {
      notlar.push(`backup failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    try {
      const n = temizle(join(ROOT, 'out')) + temizle(join(ROOT, 'packages', 'video', 'public', 'tts'));
      if (n) console.log(`Temizlik: ${n} ara dosya silindi`);
    } catch (e) {
      notlar.push(`cleanup error: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (notlar.length) await alert(`🧹 Nightly maintenance: ${notlar.join(' · ')}`);
  });

  boss.work(SABAH, async () => {
    await alert('✅ Worker is running.');
  });

  await boss.schedule(BAKIM, '30 3 * * *', {}, { tz, retryLimit: 0 });
  await boss.schedule(SABAH, '30 6 * * *', {}, { tz, retryLimit: 0 });
}
