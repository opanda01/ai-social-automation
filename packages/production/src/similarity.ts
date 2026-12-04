/**
 * Metin benzerliği (0-1). Plan embedding (vektör) benzerliği öngörüyor; embedding servisi
 * bağlanana kadar kelime ve harf üçlüsü örtüşmesi kullanılır. Eşik aynı: 0,85.
 * Bu ölçü eş anlamlıları yakalamaz ("mutluluk" ≠ "sevinç"); yalnızca aynı/çok yakın konuyu engeller.
 */
export const SIMILARITY_LIMIT = 0.85;

const STOP = new Set(['ve', 'ile', 'bir', 'bu', 'şu', 'da', 'de', 'mi', 'mı', 'mu', 'mü', 'ne', 'için', 'gibi', 'çok', 'daha']);

function normalize(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .join(' ');
}

function trigrams(s: string): Set<string> {
  const t = ` ${s} `;
  const out = new Set<string>();
  for (let i = 0; i < t.length - 2; i++) out.add(t.slice(i, i + 3));
  return out;
}

function jaccard<T>(a: Set<T>, b: Set<T>): number {
  if (!a.size && !b.size) return 1;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Kelime sırasından bağımsız (kelime kümesi) ve yazım farkına dayanıklı (harf üçlüleri); büyüğü alınır. */
export function similarity(a: string, b: string): number {
  const na = normalize(a);
  const nb = normalize(b);
  const words = jaccard(new Set(na.split(' ')), new Set(nb.split(' ')));
  const chars = jaccard(trigrams(na), trigrams(nb));
  return Math.max(words, chars);
}

export function maxSimilarity(text: string, others: string[]): { score: number; match: string | null } {
  let best = { score: 0, match: null as string | null };
  for (const o of others) {
    const s = similarity(text, o);
    if (s > best.score) best = { score: s, match: o };
  }
  return best;
}
