import type { Script } from './script.js';

/**
 * Otomatik kontrol (plan, adım 7). Render sonrası ffprobe çıktısı ve benzerlik skoru ile beslenir.
 * Bir kontrol başarısızsa video onay paneline "düzeltilmeli" olarak düşer.
 */
export interface MediaProbe {
  durationSec: number;
  width: number;
  height: number;
  /** EBU R128 entegre loudness (LUFS). */
  loudnessLufs: number;
  /** Tamamen siyah karelerin süresi (sn). */
  blackSec: number;
}

export interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

export function runChecks(p: MediaProbe, maxSimilarityToLast30: number): CheckResult[] {
  return [
    { name: 'süre', ok: p.durationSec >= 20 && p.durationSec <= 40, detail: `${p.durationSec.toFixed(1)} sn` },
    { name: 'çözünürlük', ok: p.width === 1080 && p.height === 1920, detail: `${p.width}x${p.height}` },
    { name: 'ses seviyesi', ok: p.loudnessLufs >= -16 && p.loudnessLufs <= -12, detail: `${p.loudnessLufs} LUFS (hedef -14)` },
    { name: 'siyah kare', ok: p.blackSec < 0.3, detail: `${p.blackSec.toFixed(2)} sn` },
    // Plan, fikir eleme eşiği 0,85; video için de başlangıçta aynı eşik
    { name: 'son 30 videoya benzerlik', ok: maxSimilarityToLast30 < 0.85, detail: maxSimilarityToLast30.toFixed(2) },
  ];
}

/* ------------------------------ Kanca ve tempo (docs/kanca-iyilestirme-plani.md) ------------------------------ */

/** Kanca sahnesi en çok bu kadar sürer (ScriptSchema ile aynı sınır). */
export const KANCA_MAX_SN = 2.5;
/** Kanca cümlesi en çok bu kadar kelime (2,5 sn'ye sığması için). */
export const KANCA_MAX_KELIME = 6;
/** Görsel değişim olmadan geçebilecek en uzun süre (plan §2.2: 1,5-3 sn'de bir değişim; 4 sn üstü uyarı). */
export const DEGISIMSIZ_MAX_SN = 4;
/** Ders (psikoloji bağlantısı) sahnesi en çok bu kadar sürer. */
export const DERS_MAX_SN = 6;

const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;

/**
 * Senaryo düzeyinde kontroller: kanca süresi ve kelime sayısı, değişimsiz sahne, ders süresi.
 * Süreler tahmin ya da gerçek seslendirme süresi olabilir. Hikâye formatında (`story-*`) sahne planı ölçülür:
 * değişimler = sahnenin başlangıcı + `props.sahne.planlar[].at`. Planı olmayan uzun sahne "değişimsiz" sayılır.
 */
export function scriptChecks(s: Script): CheckResult[] {
  const out: CheckResult[] = [];
  const first = s.scenes[0];
  if (first) {
    out.push({ name: 'kanca süresi', ok: first.durationSec <= KANCA_MAX_SN + 0.001, detail: `${first.durationSec.toFixed(1)} sn (en çok ${KANCA_MAX_SN})` });
    const n = wordCount(first.voiceover);
    out.push({ name: 'kanca kelime sayısı', ok: n <= KANCA_MAX_KELIME, detail: `${n} kelime (en çok ${KANCA_MAX_KELIME})` });
  }

  const still: string[] = [];
  for (const sc of s.scenes) {
    if (sc.component !== 'story-cover' && sc.component !== 'story-scene') continue;
    const props = sc.props as { sahne?: { planlar?: { at: number }[] } };
    const cuts = [0, ...(props.sahne?.planlar ?? []).map((p) => p.at).filter((at) => at > 0 && at < sc.durationSec)].sort((a, b) => a - b);
    const gap = Math.max(...cuts.map((c, i) => (cuts[i + 1] ?? sc.durationSec) - c));
    if (gap > DEGISIMSIZ_MAX_SN) still.push(`${sc.id} ${gap.toFixed(1)} sn`);
  }
  if (s.scenes.some((sc) => sc.component.startsWith('story-'))) {
    out.push({ name: 'değişimsiz sahne', ok: still.length === 0, detail: still.length ? `${still.join(', ')} (en çok ${DEGISIMSIZ_MAX_SN} sn)` : `hepsi ≤ ${DEGISIMSIZ_MAX_SN} sn` });
  }

  const lesson = s.scenes.find((sc) => sc.component === 'story-lesson');
  if (lesson) out.push({ name: 'ders süresi', ok: lesson.durationSec <= DERS_MAX_SN + 0.001, detail: `${lesson.durationSec.toFixed(1)} sn (en çok ${DERS_MAX_SN})` });
  return out;
}
