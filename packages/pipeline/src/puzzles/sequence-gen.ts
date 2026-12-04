import { verifySequence } from './sequence.js';

/**
 * Sayı dizisi üreticisi (yol haritası Faz 6.1). LLM yok: kural ailesinden rastgele parametreyle dizi üretilir,
 * verifySequence ile TEK çözüm olduğu doğrulanır; olmayan atılır ve yeniden denenir.
 */
export type Difficulty = 'kolay' | 'orta' | 'zor';

export type PuzzleLang = 'tr' | 'en';

export interface SequencePuzzle {
  kind: 'sequence';
  difficulty: Difficulty;
  question: string;
  /** Son eleman "?". */
  items: string[];
  answer: string;
  /** items.length - 1 adet; sonuncusu cevaba giden adım. */
  steps: string[];
  explanation: string;
  /** Tekrarı engellemek için kimlik (bilinen terimler + cevap). */
  hash: string;
  family: string;
}

/** Tekrarlanabilir rastgelelik (test ve "aynı gün aynı bulmaca" için). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (r: () => number, min: number, max: number) => min + Math.floor(r() * (max - min + 1));
const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
const sign = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

interface Family {
  name: string;
  /** Bilinen terimler + cevap; null = bu parametrelerle uygun değil. */
  make(r: () => number, en: boolean): { known: number[]; answer: number; steps: string[]; explanation: string } | null;
}

const arithmetic: Family = {
  name: 'aritmetik',
  make: (r, en) => {
    const d = pick(r, [2, 3, 4, 5, 6, 7, 8, 9, 11, 12, -3, -4, -5]);
    const a = d < 0 ? int(r, 40, 90) : int(r, 1, 30);
    const all = Array.from({ length: 6 }, (_, i) => a + i * d);
    return { known: all.slice(0, 5), answer: all[5]!, steps: Array(5).fill(sign(d)), explanation: en ? `${d < 0 ? `Subtract ${-d}` : `Add ${d}`} every time.` : `Her seferinde ${d < 0 ? `${-d} çıkarılıyor` : `${d} ekleniyor`}.` };
  },
};

const geometric = (ratios: number[]): Family => ({
  name: 'geometrik',
  make: (r, en) => {
    const q = pick(r, ratios);
    const a = int(r, 1, q === 2 ? 7 : 3);
    const all = Array.from({ length: 6 }, (_, i) => a * q ** i);
    return { known: all.slice(0, 5), answer: all[5]!, steps: Array(5).fill(`×${q}`), explanation: en ? `Each number is ${q} times the one before.` : `Her sayı bir öncekinin ${q} katı.` };
  },
});

const quadratic: Family = {
  name: 'ikinci derece',
  make: (r, en) => {
    const a = int(r, 1, 12);
    const d0 = int(r, 1, 6);
    const dd = pick(r, [1, 2, 3]);
    const diffs = Array.from({ length: 5 }, (_, i) => d0 + i * dd);
    const all = [a];
    for (const d of diffs) all.push(all.at(-1)! + d);
    return { known: all.slice(0, 5), answer: all[5]!, steps: diffs.map(sign), explanation: en ? `The gap grows by ${dd} each time.` : `Aradaki fark her seferinde ${dd} artıyor.` };
  },
};

const fibonacci: Family = {
  name: 'fibonacci benzeri',
  make: (r, en) => {
    const a = int(r, 1, 6);
    const b = int(r, a, a + 6);
    const all = [a, b];
    while (all.length < 6) all.push(all.at(-1)! + all.at(-2)!);
    const steps = all.slice(1).map((_, i) => (i === 0 ? sign(all[1]! - all[0]!) : `+${all[i]!}`));
    return { known: all.slice(0, 5), answer: all[5]!, steps, explanation: en ? 'Each number is the sum of the previous two.' : 'Her sayı, önceki iki sayının toplamı.' };
  },
};

const geometricDiffs: Family = {
  name: 'farklar geometrik',
  make: (r, en) => {
    const a = int(r, 1, 10);
    const d0 = int(r, 1, 3);
    const q = pick(r, [2, 3]);
    const diffs = Array.from({ length: 5 }, (_, i) => d0 * q ** i);
    const all = [a];
    for (const d of diffs) all.push(all.at(-1)! + d);
    return { known: all.slice(0, 5), answer: all[5]!, steps: diffs.map(sign), explanation: en ? `The gap ${q === 2 ? 'doubles' : 'triples'} each time.` : q === 2 ? 'Aradaki fark her seferinde ikiye katlanıyor.' : 'Aradaki fark her seferinde üçe katlanıyor.' };
  },
};

const alternating: Family = {
  name: 'dönüşümlü',
  make: (r, en) => {
    // İki iç içe aritmetik dizi: 7 terimli (6 bilinen + cevap); biri artar, biri azalır ya da farklı hızda artar
    const a = int(r, 1, 9);
    const da = pick(r, [2, 3, 4, 5]);
    const b = int(r, 20, 40);
    const db = pick(r, [-2, -3, -4, 1, 6]);
    if (da === db) return null;
    const all = Array.from({ length: 7 }, (_, i) => (i % 2 === 0 ? a + (i / 2) * da : b + ((i - 1) / 2) * db));
    if (all.some((x) => x < 0)) return null;
    const steps = all.slice(1).map((x, i) => sign(x - all[i]!));
    return { known: all.slice(0, 6), answer: all[6]!, steps, explanation: en ? `Two sequences take turns: one ${sign(da)}, the other ${sign(db)}.` : `İki dizi iç içe ilerliyor: biri ${sign(da)}, diğeri ${sign(db)}.` };
  },
};

/** Zorluk → aile havuzu. Aynı aile birden çok kez yazılarak ağırlık verilir. */
const BY_DIFFICULTY: Record<Difficulty, Family[]> = {
  kolay: [arithmetic, arithmetic, geometric([2])],
  orta: [quadratic, fibonacci, geometric([3])],
  zor: [geometricDiffs, alternating, quadratic],
};

const MAX_VALUE = 999;

/**
 * Tek çözümlü bir dizi üretir. seen: daha önce kullanılmış hash'ler (tekrar yok).
 * 200 denemede bulunamazsa hata (pratikte olmaz; testte ölçülür).
 */
export function generateSequence(difficulty: Difficulty, r: () => number, seen: ReadonlySet<string> = new Set(), lang: PuzzleLang = 'tr'): SequencePuzzle {
  for (let attempt = 0; attempt < 200; attempt++) {
    const fam = pick(r, BY_DIFFICULTY[difficulty]);
    const made = fam.make(r, lang === 'en');
    if (!made) continue;
    const { known, answer } = made;
    if ([...known, answer].some((x) => !Number.isInteger(x) || x < 0 || x > MAX_VALUE)) continue;
    // "zor" ikinci derece: farkların farkı 1 ise çok kolay kalır
    if (difficulty === 'zor' && fam === quadratic && / 1 artıyor|grows by 1 /.test(made.explanation)) continue;
    const items = [...known.map(String), '?'];
    const check = verifySequence(items, String(answer));
    if (!check.ok) continue;
    const hash = `seq:${known.join(',')}>${answer}`;
    if (seen.has(hash)) continue;
    return { kind: 'sequence', difficulty, question: lang === 'en' ? 'Next number?' : 'Sıradaki sayı ne?', items, answer: String(answer), steps: made.steps, explanation: made.explanation, hash, family: fam.name };
  }
  throw new Error(`${difficulty} dizi üretilemedi (200 deneme)`);
}
