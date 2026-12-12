import type { PuzzleLang } from './sequence-gen.js';

/**
 * Çizimli bulmacalar (LLM yok): meyve denklemi ve kibrit sorusu. İkisinin de tek cevabı olduğu kodla bellidir:
 * meyve satırları sırayla çözülür; kibritte tüm tek-çöp hamleleri denenir.
 */
export const MEYVE_ADLARI = { elma: 'elma', muz: 'muz', cilek: 'çilek', portakal: 'portakal', uzum: 'üzüm' } as const;
export const FRUIT_NAMES: Record<PuzzleLang, Record<keyof typeof MEYVE_ADLARI, string>> = {
  tr: MEYVE_ADLARI,
  en: { elma: 'apple', muz: 'banana', cilek: 'strawberry', portakal: 'orange', uzum: 'grape' },
};
export type MeyveAdi = keyof typeof MEYVE_ADLARI;
export type Islem = '+' | '×';

export interface FruitPuzzle {
  kind: 'meyve';
  difficulty: 'kolay';
  question: string;
  satirlar: { meyveler: [MeyveAdi, MeyveAdi, MeyveAdi]; toplam: number }[];
  soru: { meyveler: [MeyveAdi, MeyveAdi, MeyveAdi]; islemler: [Islem, Islem] };
  degerler: Partial<Record<MeyveAdi, number>>;
  answer: string;
  steps: string[];
  explanation: string;
  hash: string;
}

export interface MatchPuzzle {
  kind: 'kibrit';
  difficulty: 'orta';
  question: string;
  /** Yanlış denklem, ör. "5+7=2" */
  once: string;
  /** Tek çöp oynatılınca doğru olan, ör. "9-7=2" */
  sonra: string;
  answer: string;
  steps: string[];
  explanation: string;
  hash: string;
}

const int = (r: () => number, min: number, max: number) => min + Math.floor(r() * (max - min + 1));
const shuffle = <T>(r: () => number, xs: readonly T[]): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(r, 0, i);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

export function generateFruit(r: () => number, seen: ReadonlySet<string> = new Set(), lang: PuzzleLang = 'tr'): FruitPuzzle {
  const en = lang === 'en';
  for (let attempt = 0; attempt < 200; attempt++) {
    const [a, b, c] = shuffle(r, Object.keys(MEYVE_ADLARI) as MeyveAdi[]) as [MeyveAdi, MeyveAdi, MeyveAdi];
    const [va, vb, vc] = shuffle(r, [2, 3, 4, 5, 6, 7, 8, 9]) as [number, number, number];
    const degerler = { [a]: va, [b]: vb, [c]: vc };
    const meyveler = shuffle(r, [a, b, c]) as [MeyveAdi, MeyveAdi, MeyveAdi];
    const islemler: [Islem, Islem] = r() < 0.5 ? ['+', '×'] : ['×', '+'];
    const [x, y, z] = meyveler.map((m) => degerler[m]!) as [number, number, number];
    const carpimOnce = islemler[0] === '×';
    const answer = carpimOnce ? x * y + z : x + y * z;
    const [p, q, tek] = carpimOnce ? [x, y, z] : [y, z, x];
    const hash = `fruit:${va},${vb},${vc}:${meyveler.map((m) => degerler[m]).join('')}${islemler.join('')}`;
    if (seen.has(hash)) continue;
    return {
      kind: 'meyve',
      difficulty: 'kolay',
      question: en ? 'What is the last line?' : 'Son satır kaç eder?',
      satirlar: [
        { meyveler: [a, a, a], toplam: 3 * va },
        { meyveler: [b, b, a], toplam: 2 * vb + va },
        { meyveler: [b, c, c], toplam: vb + 2 * vc },
      ],
      soru: { meyveler, islemler },
      degerler,
      answer: String(answer),
      steps: [],
      explanation: en ? `Multiply first: ${p} × ${q} = ${p * q}, then add ${tek}.` : `Önce çarpma: ${p} × ${q} = ${p * q}, sonra ${tek} ekle.`,
      hash,
    };
  }
  throw new Error('meyve denklemi üretilemedi');
}

/* -------------------------------- Kibrit --------------------------------- */

const SEGMENT: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };
/** İzleyicinin de rakam sayabileceği başka çizimler; "tek çözüm" kontrolü bunları da sayar. */
const DIGER: [string, string][] = [['1', 'ef'], ['6', 'fgedc'], ['7', 'fabc'], ['9', 'abcfg']];
const sirala = (s: string) => [...s].sort().join('');
const OKU = new Map<string, string>([...Object.entries(SEGMENT).map(([d, s]) => [sirala(s), d] as [string, string]), ...DIGER.map(([d, s]) => [sirala(s), d] as [string, string])]);
const dogru = (x: number, op: string, y: number, z: number) => (op === '+' ? x + y === z : x - y === z);

/** Verilen denklemden tek çöp oynatılarak ulaşılan bütün doğru denklemler. */
export function matchSolutions(denklem: string): string[] {
  const [, sx, sop, sy, sz] = /^(\d)([+-])(\d)=(\d)$/.exec(denklem)!;
  const copler = new Set<string>();
  [sx!, sy!, sz!].forEach((d, i) => [...SEGMENT[d]!].forEach((p) => copler.add(`${i}${p}`)));
  copler.add('oh');
  if (sop === '+') copler.add('ov');
  const yerler = [...[0, 1, 2].flatMap((i) => [...'abcdefg'].map((p) => `${i}${p}`)), 'oh', 'ov'];
  const out = new Set<string>();
  for (const al of copler) {
    for (const koy of yerler) {
      if (copler.has(koy)) continue;
      const yeni = new Set(copler);
      yeni.delete(al);
      yeni.add(koy);
      const rakamlar = [0, 1, 2].map((i) => OKU.get([...yeni].filter((c) => c[0] === String(i)).map((c) => c[1]).sort().join('')));
      const op = yeni.has('oh') ? (yeni.has('ov') ? '+' : '-') : null;
      if (!op || rakamlar.some((d) => d === undefined)) continue;
      const [x, y, z] = rakamlar.map(Number) as [number, number, number];
      if (dogru(x, op, y, z)) out.add(`${x}${op}${y}=${z}`);
    }
  }
  // "=" çöpü eksiye taşınırsa denklem "x = y − z" olur; bunu da çözüm say
  if (sop === '-' && Number(sx) === Number(sy) - Number(sz)) out.add(`${sx}=${sy}-${sz}`);
  return [...out];
}

/** Tek çözümlü bütün kibrit soruları (çözümü standart rakam çizimiyle tek hamle olanlar). */
function tumSorular(): { once: string; sonra: string }[] {
  const out: { once: string; sonra: string }[] = [];
  for (let x = 0; x <= 9; x++) {
    for (const op of ['+', '-']) {
      for (let y = 0; y <= 9; y++) {
        for (let z = 0; z <= 9; z++) {
          if (dogru(x, op, y, z)) continue;
          const once = `${x}${op}${y}=${z}`;
          const cozum = matchSolutions(once);
          if (cozum.length !== 1 || !/^\d[+-]\d=\d$/.test(cozum[0]!)) continue;
          if (hamle(once, cozum[0]!)) out.push({ once, sonra: cozum[0]! });
        }
      }
    }
  }
  return out;
}

/** İki denklem arasında standart çizimle tek çöp yer değiştiriyorsa değişen sembolleri döndürür. */
function hamle(once: string, sonra: string): number[] | null {
  const parcalar = (d: string) => new Set([...d].flatMap((c, i) => [...(SEGMENT[c] ?? (c === '+' ? 'hv' : c === '-' ? 'h' : ''))].map((p) => `${i}${p}`)));
  const a = parcalar(once);
  const b = parcalar(sonra);
  const giden = [...a].filter((c) => !b.has(c));
  const gelen = [...b].filter((c) => !a.has(c));
  return giden.length === 1 && gelen.length === 1 ? [...new Set([Number(giden[0]![0]), Number(gelen[0]![0])])] : null;
}

let onbellek: { once: string; sonra: string }[] | null = null;
const goster = (d: string) => d.replace('-', ' − ').replace('+', ' + ').replace('=', ' = ');

export function generateMatch(r: () => number, seen: ReadonlySet<string> = new Set(), lang: PuzzleLang = 'tr'): MatchPuzzle {
  const en = lang === 'en';
  onbellek ??= tumSorular();
  // Çöpün bir sembolden ötekine uçtuğu sorular izlemesi daha zevkli; bitenler olursa hepsinden seç
  const uygun = onbellek.filter((s) => !seen.has(`match:${s.once}`));
  const iki = uygun.filter((s) => hamle(s.once, s.sonra)!.length === 2);
  const havuz = iki.length ? iki : uygun;
  if (!havuz.length) throw new Error('kullanılmamış kibrit sorusu kalmadı');
  const s = havuz[int(r, 0, havuz.length - 1)]!;
  const degisen = hamle(s.once, s.sonra)!.map((i) => `${s.once[i]} → ${s.sonra[i]}`.replaceAll('-', '−'));
  return {
    kind: 'kibrit',
    difficulty: 'orta',
    question: en ? 'Fix the equation!' : 'Eşitliği doğru yap!',
    once: s.once,
    sonra: s.sonra,
    answer: goster(s.sonra),
    steps: [],
    explanation: `${en ? 'One stick moved' : 'Tek çöp yer değiştirdi'}: ${degisen.join(', ')}`,
    hash: `match:${s.once}`,
  };
}
