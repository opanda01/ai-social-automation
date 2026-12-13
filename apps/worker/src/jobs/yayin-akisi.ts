/**
 * Instagram container'ını yayınlama adımı (poll-container işinin "hazır" dalı).
 * Amaç: `publishContainer` aynı yayın için HİÇBİR durumda iki kez çağrılmasın.
 *
 *  1. Atomik sahiplenme (processing → publishing). Satır dönmezse başka iş sahiplenmiştir: çık.
 *  2. publishContainer. Hata verirse sonucu bilmiyoruz → needs_check (tekrar deneme yok).
 *  3. Başarılıysa kaydı 3 denemeyle yaz; olmazsa postId'yi uyarıya yaz.
 *  İş yeniden çalışır ve durum `publishing` ama platform_post_id boşsa: yayınlamayı TEKRARLAMA, needs_check yap.
 */
export interface PublishRecord {
  id: string;
  status: string;
  platform_post_id: string | null;
  container_id: string | null;
}

export interface PublishDeps {
  /** UPDATE ... SET status='publishing' WHERE id=$1 AND platform_post_id IS NULL AND status='processing' → satır döndü mü? */
  claim(id: string): Promise<boolean>;
  publishContainer(): Promise<{ postId?: string }>;
  /** Yayın kaydını `published` yapar (+ içerik durumu). */
  savePublished(id: string, postId: string): Promise<void>;
  /** needs_check'e geçirir. Durum zaten needs_check ise false döner (tek uyarı için). */
  markUnclear(id: string, reason: string): Promise<boolean>;
  warn(text: string): Promise<void>;
  wait(ms: number): Promise<void>;
}

export type PublishOutcome = 'published' | 'already-published' | 'claimed-elsewhere' | 'unclear';

export const SAVE_ATTEMPTS = 3;
const SAVE_WAIT_MS = 700;

/** Bu durumdaki bir kayıt için yayınlama çağrısı daha önce yapılmış olabilir. */
export const publishStarted = (status: string) => status === 'publishing' || status === 'needs_check';

/** Kısa beklemeli en çok `n` deneme; hepsi başarısızsa son hatayı fırlatır. */
export async function withRetry<T>(fn: () => Promise<T>, wait: (ms: number) => Promise<void>, n = SAVE_ATTEMPTS, ms = SAVE_WAIT_MS): Promise<T> {
  let last: unknown;
  for (let i = 0; i < n; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (i < n - 1) await wait(ms * (i + 1));
    }
  }
  throw last;
}

export async function publishOnce(pub: PublishRecord, d: PublishDeps): Promise<PublishOutcome> {
  if (pub.platform_post_id) return 'already-published';

  // İş yeniden çalışıyor: önceki çalışma yayınlama çağrısına başlamış olabilir. Tekrarlama.
  if (publishStarted(pub.status)) {
    if (await d.markUnclear(pub.id, 'publish was called but the result was not saved')) await d.warn(unclearText(pub));
    return 'unclear';
  }

  if (!(await d.claim(pub.id))) return 'claimed-elsewhere';

  let postId: string | undefined;
  try {
    postId = (await d.publishContainer()).postId;
  } catch (e) {
    // Çağrı Instagram'a ulaşmış olabilir: yeniden deneme, belirsiz say.
    const reason = `publishContainer failed: ${e instanceof Error ? e.message : String(e)}`;
    if (await d.markUnclear(pub.id, reason)) await d.warn(unclearText(pub, reason));
    return 'unclear';
  }

  if (!postId) {
    const reason = 'publishContainer succeeded but returned no post id';
    if (await d.markUnclear(pub.id, reason)) await d.warn(unclearText(pub, reason));
    return 'unclear';
  }
  const id = postId;
  try {
    await withRetry(() => d.savePublished(pub.id, id), d.wait);
  } catch (e) {
    // Yayın gerçekleşti ama kayıt yazılamadı: postId'yi kaybetme.
    const error = e instanceof Error ? e.message : String(e);
    console.error(`Publication ${pub.id} is live on Instagram (postId=${id}) but could not be saved: ${error}`);
    await d.markUnclear(pub.id, `published, not saved (postId=${id})`).catch(() => false);
    await d.warn(`⚠️ Publication ${pub.id} WAS PUBLISHED on Instagram but could not be saved. postId=${id}\nSave it with: npm run yayin -- --resolve ${pub.id.slice(0, 8)} --post ${id} --i-approve`);
  }
  return 'published';
}

function unclearText(pub: PublishRecord, reason?: string): string {
  const short = pub.id.slice(0, 8);
  return (
    `⚠️ Unclear: it is not known whether publication ${pub.id} went live on Instagram${reason ? ` (${reason})` : ''}.\n` +
    `Container: ${pub.container_id ?? '?'}\n` +
    `Check the account. If the video is there: npm run yayin -- --resolve ${short} --post <postId> --i-approve\n` +
    `If it is not: npm run yayin -- --resolve ${short} --failed --i-approve`
  );
}
