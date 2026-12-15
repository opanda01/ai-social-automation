/**
 * Ekranda yazan metin → TTS'in doğru okuyacağı metin.
 * Altyazı orijinal metni gösterir; yalnızca seslendirmeye giden metin değişir.
 */
const ABBR: [RegExp, string][] = [
  [/\bM\.?\s?Ö\.?(?=\s|$)/g, 'milattan önce'],
  [/\bM\.?\s?S\.?(?=\s|$)/g, 'milattan sonra'],
  [/\bve ark\./g, 've arkadaşları'],
  [/\bvb\./g, 've benzeri'],
  [/\bvs\./g, 've saire'],
  [/\bDr\./g, 'Doktor'],
  [/\bProf\./g, 'Profesör'],
  [/%\s?(\d+)/g, 'yüzde $1'],
];

const ONES = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
const SCALES = ['', 'bin', 'milyon', 'milyar'];

/** Negatif olmayan tam sayıyı Türkçe okunuşa çevirir: 1993 → "bin dokuz yüz doksan üç". */
export function numberToTurkish(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0 || n >= 1e12) return String(n);
  if (n === 0) return 'sıfır';
  const group = (g: number, thousands: boolean): string => {
    const h = Math.floor(g / 100), t = Math.floor((g % 100) / 10), o = g % 10;
    // "bir yüz" ve "bir bin" denmez: yüz, bin
    return [h ? (h > 1 ? `${ONES[h]} yüz` : 'yüz') : '', TENS[t], o === 1 && thousands && !h && !t ? '' : ONES[o]].filter(Boolean).join(' ');
  };
  const parts: string[] = [];
  for (let i = 0, k = n; k > 0; i++, k = Math.floor(k / 1000)) {
    const g = k % 1000;
    if (g) parts.unshift([group(g, i === 1), SCALES[i]].filter(Boolean).join(' '));
  }
  return parts.join(' ');
}

/**
 * Rakamlı sayılar okunuşa çevrilir (klon sesler rakamı atlayabiliyor): "1993'te" → "bin dokuz yüz doksan üçte".
 * Saat (14:30), noktalı sürüm (1.5) ve harfe bitişik rakamlar (3D, B12) olduğu gibi kalır.
 */
function spellNumbers(text: string): string {
  return text.replace(
    /(?<![\p{L}\d]|\d[.,:/])(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(?:['’](\p{L}+))?(?![\p{L}\d]|[.,:/]\d)/gu,
    (_m, whole: string, fraction: string | undefined, suffix: string | undefined) => {
      const read = numberToTurkish(Number(whole.replace(/\./g, '')));
      const rest = fraction ? ` virgül ${[...fraction].map((c) => (c === '0' ? 'sıfır' : ONES[Number(c)])).join(' ')}` : '';
      return read + rest + (suffix ?? '');
    },
  );
}

/** How to say words the voice gets wrong: written form → spelling to say. Case does not matter. */
export type Pronunciations = Readonly<Record<string, string>>;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * "Girocard'ı" → "jirokartı" with { Girocard: 'jirokart' }. Whole words only, longest entry first.
 * A suffix after an apostrophe stays and the apostrophe goes (voices pause at it). The screen text and subtitles keep the written form.
 */
export function applyPronunciations(text: string, map: Pronunciations): string {
  const keys = Object.keys(map).filter((k) => k.trim()).sort((a, b) => b.length - a.length);
  if (!keys.length) return text;
  const lower = new Map(keys.map((k) => [k.toLowerCase(), map[k]!]));
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${keys.map(escapeRe).join('|')})(?:['’](\\p{L}+))?(?![\\p{L}\\p{N}])`, 'giu');
  return text.replace(re, (_m, word: string, suffix: string | undefined) => (lower.get(word.toLowerCase()) ?? word) + (suffix ?? ''));
}

export function toSpoken(text: string, lang: 'tr' | 'en' = 'tr', pronunciations?: Pronunciations): string {
  let t = pronunciations ? applyPronunciations(text, pronunciations) : text;
  // The expansions are Turkish; English text is read as written
  for (const [re, rep] of lang === 'tr' ? ABBR : []) t = t.replace(re, rep);
  if (lang === 'tr') t = spellNumbers(t);
  return t
    .replace(/[“”"«»]/g, '') // tırnaklar okunmaz; sözün başını duraklama belirtir
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Hizalama için kelime karşılaştırma biçimi: küçük harf, yalnızca harf/rakam. */
export function normWord(w: string): string {
  return w
    .toLocaleLowerCase('tr')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/[âà]/g, 'a')
    .replace(/[îì]/g, 'i')
    .replace(/[ûù]/g, 'u');
}
