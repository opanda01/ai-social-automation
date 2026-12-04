const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Plan, "Ölçüm sıklığı":
 * 0-72 saat → saatte bir, 3-7 gün → 6 saatte bir, 8-30 gün → günde bir, 30+ gün → haftada bir
 */
export function measureIntervalMs(publishedAt: Date, now = new Date()): number {
  const age = now.getTime() - publishedAt.getTime();
  if (age < 72 * HOUR) return HOUR;
  if (age < 7 * DAY) return 6 * HOUR;
  if (age < 30 * DAY) return DAY;
  return 7 * DAY;
}

export function isDue(publishedAt: Date, lastMeasuredAt: Date | null, now = new Date()): boolean {
  if (!lastMeasuredAt) return true;
  return now.getTime() - lastMeasuredAt.getTime() >= measureIntervalMs(publishedAt, now);
}

export interface Snapshot {
  at: Date;
  value: number | null;
}

/**
 * API yalnızca lifetime toplam veriyor; zaman serisini ardışık anlık görüntülerin farkından kurarız.
 * null (veri yok) olan noktalar atlanır, sıfır sayılmaz.
 */
export function deltas(snaps: Snapshot[]): { from: Date; to: Date; delta: number }[] {
  const valid = snaps.filter((s): s is { at: Date; value: number } => s.value !== null).sort((a, b) => +a.at - +b.at);
  const out: { from: Date; to: Date; delta: number }[] = [];
  for (let i = 1; i < valid.length; i++) {
    const prev = valid[i - 1]!;
    const cur = valid[i]!;
    out.push({ from: prev.at, to: cur.at, delta: Math.max(0, cur.value - prev.value) });
  }
  return out;
}

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/**
 * Plan, "Deney kuralı": videoyu kendi hesabının son 14 günlük medyanına göre puanla.
 * 10'dan az örnek varsa karar verilmez (null döner).
 */
export function scoreVsBaseline(value: number, last14Days: number[]): number | null {
  if (last14Days.length < 10) return null;
  const med = median(last14Days);
  return med && med > 0 ? value / med : null;
}

/** Türetilmiş oranlar (plan, metrik tablosu). Payda yoksa null. */
export function derived(m: Record<string, number | null>, durationSec: number) {
  const ratio = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? a / b : null);
  const avgWatchSec = m.ig_reels_avg_watch_time != null ? m.ig_reels_avg_watch_time / 1000 : null;
  return {
    rewatchRatio: ratio(m.views, m.reach),
    watchPercent: avgWatchSec != null ? avgWatchSec / durationSec : null,
    shareRate: ratio(m.shares, m.reach),
    saveRate: ratio(m.saved, m.reach),
    sharesPlusSavesPer1kViews: m.views ? (((m.shares ?? 0) + (m.saved ?? 0)) / m.views) * 1000 : null,
  };
}
