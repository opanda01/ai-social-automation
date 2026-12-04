/**
 * Sayı dizisi doğrulayıcı (niches/mantik-bulmacalari.yaml → redLines: tek çözüm şartı).
 * Bilinen basit kuralları dener; dizideki tüm bilinen terimleri açıklayan kurallar
 * FARKLI cevaplar veriyorsa bulmaca belirsizdir ve onaya gitmez.
 */
export interface Rule {
  name: string;
  /** Bilinen terimlerden sonrakini tahmin eder; kural uymuyorsa null. */
  next(xs: number[]): number | null;
}

const eq = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const diffs = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]!);
const allEq = (xs: number[]) => xs.length > 0 && xs.every((x) => eq(x, xs[0]!));

export const RULES: Rule[] = [
  {
    name: 'aritmetik (sabit fark)',
    next: (xs) => {
      const d = diffs(xs);
      return xs.length >= 3 && allEq(d) ? xs.at(-1)! + d[0]! : null;
    },
  },
  {
    name: 'geometrik (sabit oran)',
    next: (xs) => {
      if (xs.length < 3 || xs.some((x) => x === 0)) return null;
      const r = xs.slice(1).map((x, i) => x / xs[i]!);
      return allEq(r) ? xs.at(-1)! * r[0]! : null;
    },
  },
  {
    name: 'ikinci derece (farkların farkı sabit)',
    next: (xs) => {
      const d = diffs(xs);
      const d2 = diffs(d);
      return xs.length >= 4 && allEq(d2) ? xs.at(-1)! + d.at(-1)! + d2[0]! : null;
    },
  },
  {
    name: 'fibonacci benzeri (önceki ikinin toplamı)',
    next: (xs) => {
      if (xs.length < 4) return null;
      for (let i = 2; i < xs.length; i++) if (!eq(xs[i]!, xs[i - 1]! + xs[i - 2]!)) return null;
      return xs.at(-1)! + xs.at(-2)!;
    },
  },
  {
    name: 'farklar geometrik',
    next: (xs) => {
      const d = diffs(xs);
      if (xs.length < 4 || d.some((x) => x === 0)) return null;
      const r = d.slice(1).map((x, i) => x / d[i]!);
      return allEq(r) ? xs.at(-1)! + d.at(-1)! * r[0]! : null;
    },
  },
  {
    name: 'dönüşümlü iki aritmetik dizi',
    next: (xs) => {
      if (xs.length < 6) return null; // her alt dizide en az 3 terim (2 fark) olmalı
      const even = xs.filter((_, i) => i % 2 === 0);
      const odd = xs.filter((_, i) => i % 2 === 1);
      const de = diffs(even);
      const dodd = diffs(odd);
      if (!allEq(de) || !allEq(dodd)) return null;
      // Sıradaki terim hangi alt diziye düşüyor?
      return xs.length % 2 === 0 ? even.at(-1)! + de[0]! : odd.at(-1)! + dodd[0]!;
    },
  },
];

export interface SequenceCheck {
  ok: boolean;
  matches: { rule: string; next: number }[];
  reason: string;
}

/** items: ["2","6",...,"?"], answer: "42" */
export function verifySequence(items: string[], answer: string): SequenceCheck {
  if (items.at(-1) !== '?') return { ok: false, matches: [], reason: 'Son eleman "?" olmalı' };
  const xs = items.slice(0, -1).map(Number);
  if (xs.some((x) => !Number.isFinite(x))) return { ok: false, matches: [], reason: 'Sayısal olmayan terim var' };
  // 3 terim her ikinci derece kurala uyar (ör. 1,2,4 → 8 de olur 7 de); en az 4 bilinen terim şart
  if (xs.length < 4) return { ok: false, matches: [], reason: 'En az 4 bilinen terim gerekli (daha kısası belirsiz)' };

  const matches = RULES.flatMap((r) => {
    const n = r.next(xs);
    return n === null ? [] : [{ rule: r.name, next: n }];
  });
  const answers = [...new Set(matches.map((m) => m.next))];
  const expected = Number(answer);

  if (matches.length === 0) return { ok: false, matches, reason: 'Hiçbir kural uymadı: elle doğrula veya yeni kural ekle' };
  if (answers.length > 1) return { ok: false, matches, reason: `Belirsiz: farklı kurallar farklı cevap veriyor (${answers.join(', ')})` };
  if (!eq(answers[0]!, expected)) return { ok: false, matches, reason: `Cevap yanlış: kurallar ${answers[0]} diyor, verilen ${answer}` };
  return { ok: true, matches, reason: `Tek cevap: ${answer}` };
}
