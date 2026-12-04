import type { Script } from '../script.js';
import type { CheckResult } from '../checks.js';

/**
 * Kaynak doğrulama (§3.3: kaynaksız iddia onaya gitmez). Ücretsiz:
 *  - DOI → Crossref'te kayıt var mı, başlık senaryodaki künyeyle örtüşüyor mu
 *  - diğer bağlantılar → sayfa açılıyor mu
 * Model DOI uydurabilir; bu kontrol onu yakalamak için. İçeriğin iddiayı desteklediğini insan onayı kontrol eder.
 */
const UA = 'reels-otomasyon/0.1 (kaynak dogrulama)';

export async function verifyClaims(script: Script, fetchFn: typeof fetch = fetch): Promise<CheckResult[]> {
  return Promise.all(script.claims.map((c) => verifyOne(c, fetchFn)));
}

async function verifyOne(c: Script['claims'][number], fetchFn: typeof fetch): Promise<CheckResult> {
  const name = `kaynak: ${c.sourceTitle.slice(0, 60)}`;
  const doi = c.sourceUrl.match(/doi\.org\/(10\.\d{4,9}\/\S+)$/i)?.[1];
  try {
    if (doi) {
      const res = await fetchFn(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
      if (res.status === 404) return { name, ok: false, detail: `DOI kayıtlı değil (uydurma olabilir): ${doi}` };
      if (!res.ok) return { name, ok: false, detail: `Crossref ${res.status}; elle kontrol et` };
      const body = (await res.json()) as {
        message?: { title?: string[]; 'container-title'?: string[]; issued?: { 'date-parts'?: number[][] }; 'updated-by'?: { type?: string; DOI?: string }[] };
      };
      const title = body.message?.title?.[0] ?? '';
      const year = body.message?.issued?.['date-parts']?.[0]?.[0];
      // Geri çekilmiş / kaldırılmış / hakkında endişe bildirimi olan yayın kaynak olamaz (DOI "doğru" olsa bile)
      const flag = retractionNotice(title, body.message?.['updated-by']);
      if (flag) return { name, ok: false, detail: `Yayın ${flag}: "${title}" (${year ?? '?'}). Başka bir kaynak seç.` };
      const overlap = titleOverlap(title, c.sourceTitle);
      const ok = overlap >= 0.6;
      return { name, ok, detail: `${ok ? 'DOI doğru' : 'DOI var ama başlık tutmuyor'}: "${title}" (${year ?? '?'}) · örtüşme ${(overlap * 100).toFixed(0)}%` };
    }
    const res = await fetchFn(c.sourceUrl, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    return { name, ok: res.ok, detail: res.ok ? `sayfa açılıyor (${res.status})` : `sayfa açılmıyor (${res.status})` };
  } catch (e) {
    return { name, ok: false, detail: `erişilemedi: ${(e as Error).message}` };
  }
}

/** Crossref kaydı yayının geri çekildiğini ya da sorunlu olduğunu söylüyor mu? Sorun yoksa null. */
export function retractionNotice(title: string, updatedBy: { type?: string }[] = []): string | null {
  const types = updatedBy.map((u) => (u.type ?? '').toLowerCase());
  if (types.some((t) => t.includes('retraction')) || /^\s*retract(ed|ion)\b/i.test(title)) return 'geri çekilmiş (retraction)';
  if (types.some((t) => t.includes('withdrawal') || t.includes('removal')) || /^\s*withdrawn\b/i.test(title)) return 'kaldırılmış (withdrawal)';
  if (types.some((t) => t.includes('expression') && t.includes('concern')) || /^\s*expression of concern\b/i.test(title)) return 'hakkında endişe bildirimi var (expression of concern)';
  return null;
}

const words = (s: string) =>
  new Set(
    s
      .toLocaleLowerCase('en')
      .replace(/<[^>]+>/g, ' ')
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 3),
  );

/** Crossref başlığındaki anlamlı kelimelerin ne kadarı künyede geçiyor (0-1). */
export function titleOverlap(crossrefTitle: string, citation: string): number {
  const a = words(crossrefTitle);
  if (!a.size) return 0;
  const b = words(citation);
  let hit = 0;
  for (const w of a) if (b.has(w)) hit++;
  return hit / a.size;
}
