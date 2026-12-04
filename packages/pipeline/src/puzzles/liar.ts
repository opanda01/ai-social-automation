import type { PuzzleLang } from './sequence-gen.js';
/**
 * "Kim Yalan Söylüyor" (yol haritası Faz 6.2). Bir olay, n kişi (3-4), her biri tek ifade, tam 1 kişi yalan söylüyor.
 * İfadeler mantık formülü olarak tutulur; çözücü tüm (suçlu × doğru/yalan) atamalarını dener.
 * Bulmaca yalnızca TEK çözüm (tek suçlu + tek yalancı) varsa kabul edilir (niş redLines: tek çözüm şartı).
 */

export type Claim =
  | { type: 'ben-degil' } // "Ben yapmadım."
  | { type: 'yapti'; who: number } // "X yaptı."
  | { type: 'yapmadi'; who: number } // "X yapmadı."
  | { type: 'yalanci'; who: number } // "X yalan söylüyor."
  | { type: 'durust'; who: number }; // "X doğru söylüyor."

export interface Scenario {
  /** Soru: "Vazoyu kim kırdı?" */
  question: string;
  /** "Vazoyu {X} kırdı." */
  did: string;
  /** "Vazoyu {X} kırmadı." */
  didNot: string;
  /** "Ben kırmadım." */
  notMe: string;
}

export const SCENARIOS: Scenario[] = [
  { question: 'Vazoyu kim kırdı?', did: '{X} kırdı.', didNot: '{X} kırmadı.', notMe: 'Ben kırmadım.' },
  { question: 'Pastayı kim yedi?', did: '{X} yedi.', didNot: '{X} yemedi.', notMe: 'Ben yemedim.' },
  { question: 'Anahtarı kim sakladı?', did: '{X} sakladı.', didNot: '{X} saklamadı.', notMe: 'Ben saklamadım.' },
  { question: 'Kurabiyeleri kim aldı?', did: '{X} aldı.', didNot: '{X} almadı.', notMe: 'Ben almadım.' },
  { question: 'Bitkiyi kim sulamadı?', did: '{X} unuttu.', didNot: '{X} unutmadı.', notMe: 'Ben unutmadım.' },
];

const SCENARIOS_EN: Scenario[] = [
  { question: 'Who broke the vase?', did: '{X} broke it.', didNot: "{X} didn't break it.", notMe: "I didn't break it." },
  { question: 'Who ate the cake?', did: '{X} ate it.', didNot: "{X} didn't eat it.", notMe: "I didn't eat it." },
  { question: 'Who hid the key?', did: '{X} hid it.', didNot: "{X} didn't hide it.", notMe: "I didn't hide it." },
  { question: 'Who took the cookies?', did: '{X} took them.', didNot: "{X} didn't take them.", notMe: "I didn't take them." },
  { question: 'Who forgot the plant?', did: '{X} forgot.', didNot: "{X} didn't forget.", notMe: "I didn't forget." },
];
/** Same order as NAMES: each English name shares the face of its Turkish counterpart. */
export const NAMES_EN = ['Alex', 'Emma', 'Sam', 'Max', 'Zoe', 'Leo', 'Mia', 'Ben'] as const;

/** ai-cift karakterleri (Ece, Mert) bilerek yok: nişler karışmasın. */
export const NAMES = ['Ali', 'Ayşe', 'Can', 'Deniz', 'Zeynep', 'Emre', 'Selin', 'Burak'] as const;

export interface LiarPuzzle {
  kind: 'liar';
  scenario: Scenario;
  names: string[];
  claims: Claim[];
  /** Ekranda/seste: her kişinin cümlesi. */
  statements: string[];
  culprit: number;
  liar: number;
  /** Çözüm yolu: her "X yalancıysa" varsayımının sonucu (≤ 4 satır). */
  reasoning: string[];
  hash: string;
}

/** İfadenin doğruluk değeri: culprit = suçlu, honest[i] = i doğru mu söylüyor. */
export function evalClaim(c: Claim, speaker: number, culprit: number, honest: boolean[]): boolean {
  switch (c.type) {
    case 'ben-degil':
      return culprit !== speaker;
    case 'yapti':
      return culprit === c.who;
    case 'yapmadi':
      return culprit !== c.who;
    case 'yalanci':
      return !honest[c.who];
    case 'durust':
      return honest[c.who]!;
  }
}

export interface Solution {
  culprit: number;
  liars: number[];
}

/** Tüm çözümler (tam `liarCount` yalancı). Doğru söyleyenin ifadesi doğru, yalancınınki yanlış olmalı. */
export function solve(claims: Claim[], liarCount = 1): Solution[] {
  const n = claims.length;
  const out: Solution[] = [];
  for (let culprit = 0; culprit < n; culprit++) {
    for (let mask = 0; mask < 1 << n; mask++) {
      const honest = Array.from({ length: n }, (_, i) => !((mask >> i) & 1));
      const liars = honest.flatMap((h, i) => (h ? [] : [i]));
      if (liars.length !== liarCount) continue;
      if (claims.every((c, i) => evalClaim(c, i, culprit, honest) === honest[i])) out.push({ culprit, liars });
    }
  }
  return out;
}

export function claimText(c: Claim, s: Scenario, names: readonly string[], lang: PuzzleLang = 'tr'): string {
  switch (c.type) {
    case 'ben-degil':
      return s.notMe;
    case 'yapti':
      return s.did.replace('{X}', names[c.who]!);
    case 'yapmadi':
      return s.didNot.replace('{X}', names[c.who]!);
    case 'yalanci':
      return lang === 'en' ? `${names[c.who]} is lying.` : `${names[c.who]} yalan söylüyor.`;
    case 'durust':
      return lang === 'en' ? `${names[c.who]} is telling the truth.` : `${names[c.who]} doğru söylüyor.`;
  }
}

/** "X yalancıysa" varsayımlarıyla çözüm yolu: yanlış varsayımlar çelişki verir, doğrusu suçluyu gösterir. */
function reasoningFor(claims: Claim[], names: readonly string[], sol: Solution, lang: PuzzleLang): string[] {
  const en = lang === 'en';
  const lines: string[] = [];
  for (let liar = 0; liar < claims.length; liar++) {
    const honest = claims.map((_, i) => i !== liar);
    const culprits = claims.map((_, c) => c).filter((c) => claims.every((cl, i) => evalClaim(cl, i, c, honest) === honest[i]));
    if (liar === sol.liars[0]) lines.push(en ? `If ${names[liar]} lies → ${names[sol.culprit]} did it. Consistent!` : `${names[liar]} yalancıysa → suçlu ${names[sol.culprit]}. Tutarlı!`);
    else if (en) lines.push(`If ${names[liar]} lies → ${culprits.length ? 'several culprits' : 'contradiction'}.`);
    else lines.push(`${names[liar]} yalancıysa → ${culprits.length ? 'birden çok suçlu çıkar' : 'çelişki'}.`);
  }
  return lines;
}

/** Rastgele ifade (konuşan kendisi hakkında "yalancı/dürüst" demez). */
function randomClaim(r: () => number, speaker: number, n: number): Claim {
  const others = Array.from({ length: n }, (_, i) => i).filter((i) => i !== speaker);
  const who = others[Math.floor(r() * others.length)]!;
  const k = r();
  if (k < 0.25) return { type: 'ben-degil' };
  if (k < 0.5) return { type: 'yapti', who };
  if (k < 0.65) return { type: 'yapmadi', who };
  if (k < 0.85) return { type: 'yalanci', who };
  return { type: 'durust', who };
}

/** Tek çözümlü bulmaca üretir (n = 3 ya da 4). seen: kullanılmış hash'ler. */
export function generateLiar(r: () => number, n: 3 | 4 = 3, seen: ReadonlySet<string> = new Set(), lang: PuzzleLang = 'tr'): LiarPuzzle {
  // Çeşitlilik: kendiliğinden çoğunlukla "yalancı = suçlu" çıkıyor (3 kişide ~%70). Yarısında farklı kişi hedeflenir.
  const wantDifferent = r() < 0.5;
  for (let attempt = 0; attempt < 5000; attempt++) {
    const claims = Array.from({ length: n }, (_, i) => randomClaim(r, i, n));
    // En az bir ifade suçluyla ilgili olmalı; yalnızca "yalancı/dürüst" zinciri izleyiciye anlamsız gelir
    if (!claims.some((c) => c.type === 'ben-degil' || c.type === 'yapti' || c.type === 'yapmadi')) continue;
    // En az bir "yalan/doğru söylüyor" ifadesi olsun: bulmacanın tadı bu
    if (!claims.some((c) => c.type === 'yalanci' || c.type === 'durust')) continue;
    // Her kişinin cümlesi farklı olsun ("ben-degil" kişiye göre aynı metin; iki kişi aynı kişiyi suçlarsa da tekrar olur)
    const keys = claims.map((c) => ('who' in c ? `${c.type}${c.who}` : c.type));
    if (new Set(keys).size < n) continue;
    const sols = solve(claims, 1);
    if (sols.length !== 1) continue;
    const sol = sols[0]!;
    if (wantDifferent && sol.liars[0] === sol.culprit && attempt < 4000) continue;
    const pool: string[] = [...(lang === 'en' ? NAMES_EN : NAMES)];
    const names: string[] = [];
    for (let i = 0; i < n; i++) names.push(pool.splice(Math.floor(r() * pool.length), 1)[0]!);
    const scenarios = lang === 'en' ? SCENARIOS_EN : SCENARIOS;
    const scenario = scenarios[Math.floor(r() * scenarios.length)]!;
    const hash = `liar:${n}:${claims.map((c) => ('who' in c ? `${c.type}${c.who}` : c.type)).join('|')}`;
    if (seen.has(hash)) continue;
    return {
      kind: 'liar',
      scenario,
      names,
      claims,
      statements: claims.map((c) => claimText(c, scenario, names, lang)),
      culprit: sol.culprit,
      liar: sol.liars[0]!,
      reasoning: reasoningFor(claims, names, sol, lang),
      hash,
    };
  }
  throw new Error('Tek çözümlü "kim yalan söylüyor" bulmacası üretilemedi');
}

