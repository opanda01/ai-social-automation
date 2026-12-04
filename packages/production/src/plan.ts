import type { Niche } from '@ro/core';
import { FORMAT_ID as HIKAYE } from '@ro/pipeline/formats/hikaye-anlatimi';

/** Kodda üreticisi ve şablonu hazır olan formatlar (niş → format id'leri). Yeni format eklenince buraya yazılır. */
export const READY_FORMATS: Record<string, readonly string[]> = {
  psikoloji: [HIKAYE, 'mit-mi-gercek-mi'],
  'mantik-bulmacalari': ['geri-sayim', 'kim-yalan-soyluyor'],
  'ai-cift': ['mesajlasma'],
};

/**
 * §10.2 adım 3: aynı format art arda iki gün kullanılmaz.
 * Hazır tek format varsa mecburen o seçilir ve not düşülür (rapor/Telegram mesajında görünür).
 */
export function pickFormat(niche: Niche, lastFormatId: string | null): { formatId: string; note?: string } {
  const ready = niche.formats.map((f) => f.id).filter((id) => READY_FORMATS[niche.slug]?.includes(id));
  if (!ready.length) throw new Error(`${niche.slug} nişinde üretimi hazır format yok`);
  const fresh = ready.filter((id) => id !== lastFormatId);
  if (fresh.length) return { formatId: fresh[0]! };
  return { formatId: ready[0]!, note: `Yalnızca "${ready[0]}" formatı hazır; dünkü formatla aynı (format dönüşümü için yeni şablon gerekli)` };
}

/** Niş saat diliminde "YYYY-MM-DD". Günlük işin anahtarı ve "günde kaç yayın" sayımı bununla yapılır. */
export function localDate(d: Date, tz: string): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}

/** Saat dilimindeki yerel saat → UTC Date. (Dilim kayması Intl ile hesaplanır; yaz saati de doğru çalışır.) */
export function zonedTime(dateStr: string, hhmm: string, tz: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number) as [number, number, number];
  const [h, mi] = hhmm.split(':').map(Number) as [number, number];
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const offset = tzOffsetMs(new Date(guess), tz);
  const first = guess - offset;
  // Yaz saati geçiş anında ofset değişmiş olabilir: bir kez düzelt
  return new Date(guess - tzOffsetMs(new Date(first), tz));
}

function tzOffsetMs(d: Date, tz: string): number {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(d);
  const g = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(d.getTime() / 1000) * 1000;
}

/**
 * §10.2 adım 7: onaylı video "sıradaki saat diliminde" yayınlanır.
 * Şimdiden en az `leadMin` dakika sonraki ilk slot; o yerel günde zaten `postsPerDay` yayın varsa ertesi gün.
 * `taken`: yerel gün → o gün planlı/yapılmış yayın sayısı.
 */
export function nextSlot(
  schedule: Niche['schedule'],
  tz: string,
  now: Date,
  taken: Record<string, number> = {},
  leadMin = 30,
): Date {
  const slots = [...schedule.slots].sort();
  const earliest = now.getTime() + leadMin * 60_000;
  for (let day = 0; day < 14; day++) {
    const date = localDate(new Date(now.getTime() + day * 86_400_000), tz);
    if ((taken[date] ?? 0) >= schedule.postsPerDay) continue;
    for (const s of slots) {
      const t = zonedTime(date, s, tz);
      if (t.getTime() >= earliest) return t;
    }
  }
  throw new Error('14 gün içinde boş yayın saati bulunamadı');
}
