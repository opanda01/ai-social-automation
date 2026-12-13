import React from 'react';
import { SAFE } from '../layout';

export interface Kelime {
  word: string;
  startSec: number;
  endSec: number;
}

const PAGE_WORDS = 8;
const PAGE_CHARS = 30;
const chars = (ws: Kelime[]) => ws.reduce((t, w) => t + w.word.length + 1, 0) - 1;

/**
 * Bir cümle öbeğini en az sayıda sayfaya böler; sayfalar birbirine yakın uzunlukta olur ve (mümkünse) en az 2 kelime içerir.
 * (Doldur-ve-kes yöntemi son kelimeyi tek başına yeni sayfaya atardı: ekranda tek kelime parlıyordu.)
 * Küçük dinamik programlama: sayfa sayısı p için harf uzunluklarının kareleri toplamını en aza indirir.
 */
function split(part: Kelime[]): Kelime[][] {
  const m = part.length;
  if (m <= PAGE_WORDS && chars(part) <= PAGE_CHARS) return [part];
  const min = m >= 4 ? 2 : 1;
  const fits = (i: number, j: number) => j - i >= min && j - i <= PAGE_WORDS && (j - i === 1 || chars(part.slice(i, j)) <= PAGE_CHARS);
  for (let p = Math.ceil(m / PAGE_WORDS); p <= m; p++) {
    // dp[k][j]: ilk j kelimeyi k sayfaya bölmenin en düşük maliyeti
    const dp: number[][] = Array.from({ length: p + 1 }, () => Array<number>(m + 1).fill(Infinity));
    const back: number[][] = Array.from({ length: p + 1 }, () => Array<number>(m + 1).fill(-1));
    dp[0]![0] = 0;
    for (let k = 1; k <= p; k++)
      for (let j = 1; j <= m; j++)
        for (let i = 0; i < j; i++) {
          if (dp[k - 1]![i] === Infinity || !fits(i, j)) continue;
          const c = dp[k - 1]![i]! + chars(part.slice(i, j)) ** 2;
          if (c < dp[k]![j]!) {
            dp[k]![j] = c;
            back[k]![j] = i;
          }
        }
    if (dp[p]![m] === Infinity) continue;
    const pages: Kelime[][] = [];
    for (let k = p, j = m; k > 0; k--) {
      const i = back[k]![j]!;
      pages.unshift(part.slice(i, j));
      j = i;
    }
    return pages;
  }
  return [part]; // sığdırılamadı: olduğu gibi bırak
}

/**
 * Kelime kelime altyazı sayfaları (§2.3): en çok ~2 satır (8 kelime / 30 harf).
 * Cümle sonunda (en az 3 kelime birikmişse) yeni sayfa; uzun cümle dengeli bölünür.
 */
export function paginate(words: Kelime[]): Kelime[][] {
  const parts: Kelime[][] = [];
  let cur: Kelime[] = [];
  for (const w of words) {
    cur.push(w);
    if (/[.?!:]["”]?$/.test(w.word) && cur.length >= 3) {
      parts.push(cur);
      cur = [];
    }
  }
  if (cur.length) parts.push(cur);
  return parts.flatMap(split);
}

/** Sayfa ilk kelimeden bu kadar önce açılır, son kelimeden bu kadar sonra kapanır (sn). */
const LEAD = 0.05;
const TAIL = 0.25;
/** Sayfa açılırken kısa belirme süresi (sn). */
const FADE = 0.08;

/**
 * t anında gösterilecek sayfa: açılmış olanların SONUNCUSU. (İlk eşleşeni almak, önceki cümlenin kuyruğunu
 * yeni cümlenin önüne geçirir; kısa aralıklarda yeni cümlenin ilk kelimeleri görünmezdi.)
 */
export function activePage(pages: Kelime[][], t: number): Kelime[] | undefined {
  let page: Kelime[] | undefined;
  for (const pg of pages) {
    if (pg[0]!.startSec - LEAD <= t) page = pg;
    else break;
  }
  return page && t < page.at(-1)!.endSec + TAIL ? page : undefined;
}

/**
 * O an söylenen kelime vurgu renginde. words: sahne başına kelimeler (sayfa sahne sınırını aşmasın).
 * Hikâye Anlatımı ve Mit mi Gerçek mi şablonları ortak kullanır.
 */
export const Altyazi: React.FC<{ words: Kelime[][]; t: number; font: string; color: string; accent: string; top?: number; size?: number }> = ({
  words,
  t,
  font,
  color,
  accent,
  top = 1262,
  size = 64,
}) => {
  const pages = React.useMemo(() => words.flatMap(paginate), [words]);
  const page = activePage(pages, t);
  if (!page) return null;
  // Vurgu: başlamış son kelime. Kelimeler arası sessizlikte önceki kelime vurgulu kalır (titremesin); sayfanın son kelimesi bitince söner.
  let last = -1;
  page.forEach((w, i) => {
    if (t >= w.startSec) last = i;
  });
  const fade = Math.min(1, Math.max(0, (t - (page[0]!.startSec - LEAD)) / FADE));
  return (
    <div style={{ position: 'absolute', top, left: SAFE.left + 20, right: SAFE.right + 20, textAlign: 'center', fontFamily: font, fontWeight: 700, fontSize: size, lineHeight: 1.22, opacity: fade, translate: `0px ${(1 - fade) * 10}px` }}>
      {page.map((w, i) => {
        const active = i === last && (i < page.length - 1 || t < w.endSec);
        const spoken = i < last || (i === last && !active);
        return (
          <span key={i} style={{ color: active ? accent : color, opacity: active || spoken ? 1 : 0.5 }}>
            {w.word}{' '}
          </span>
        );
      })}
    </div>
  );
};
