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

export function toSpoken(text: string, lang: 'tr' | 'en' = 'tr'): string {
  let t = text;
  // The expansions are Turkish; English text is read as written
  for (const [re, rep] of lang === 'tr' ? ABBR : []) t = t.replace(re, rep);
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
