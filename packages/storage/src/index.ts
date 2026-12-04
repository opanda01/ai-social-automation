/**
 * Video adresi: Instagram (Instagram Login yolu) videoyu herkese açık bir https adresinden kendisi çeker.
 * Doğrudan dosya yükleme bu yolda yok (bkz. docs/raporlar/faz-2.md).
 *
 * VIDEO_HOST=tunel (varsayılan): yayın anında PC'den geçici Cloudflare tüneli. 0 TL, hesap/kart yok.
 * VIDEO_HOST=s3: S3 uyumlu depolama (Cloudflare R2). Süreli imzalı adres.
 */
import { S3Host } from './s3.js';
import { TunnelHost } from './tunnel.js';

export interface OpenVideo {
  url: string;
  /** Instagram videoyu çekmeyi bitirince (ya da hata olunca) çağrılır. Birden çok kez çağrılabilir. */
  close(): Promise<void>;
}

export interface VideoHost {
  readonly kind: 'tunel' | 's3';
  /** localPath: diskteki mp4. key: kalıcı ad (ör. psikoloji/2026-12-01-x.mp4). */
  open(localPath: string, key: string): Promise<OpenVideo>;
}

export function hostFromEnv(env: NodeJS.ProcessEnv = process.env): VideoHost {
  const kind = env.VIDEO_HOST || 'tunel';
  if (kind === 'tunel') return new TunnelHost();
  if (kind === 's3') return S3Host.fromEnv(env);
  throw new Error(`VIDEO_HOST bilinmiyor: ${kind} (tunel | s3)`);
}

export { TunnelHost } from './tunnel.js';
export { S3Host } from './s3.js';
export { checkFastStart } from './mp4.js';

/* ---- Açık adresler: yayın işi açar, container sorgusu bitince kapatır (aynı worker süreci). ---- */
const openByKey = new Map<string, { video: OpenVideo; timer: NodeJS.Timeout }>();
/** Unutulan tünel sonsuza kadar açık kalmasın. Instagram genelde 1-3 dk'da çeker. */
const MAX_OPEN_MS = 20 * 60_000;

export function remember(id: string, video: OpenVideo) {
  const timer = setTimeout(() => void release(id), MAX_OPEN_MS);
  timer.unref();
  openByKey.set(id, { video, timer });
}

export async function release(id: string) {
  const o = openByKey.get(id);
  if (!o) return;
  openByKey.delete(id);
  clearTimeout(o.timer);
  await o.video.close().catch(() => {});
}

export function isOpen(id: string) {
  return openByKey.has(id);
}
