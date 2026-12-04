import React from 'react';
import { SAFE } from '../layout';

export interface Kelime {
  word: string;
  startSec: number;
  endSec: number;
}

/** Kelime kelime altyazı sayfaları (§2.3): en çok ~2 satır (8 kelime / 30 harf), cümle sonunda yeni sayfa. */
export function paginate(words: Kelime[]): Kelime[][] {
  const pages: Kelime[][] = [];
  let cur: Kelime[] = [];
  let chars = 0;
  for (const w of words) {
    if (cur.length && (cur.length >= 8 || chars + w.word.length > 30)) {
      pages.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(w);
    chars += w.word.length + 1;
    if (/[.?!:]["”]?$/.test(w.word) && cur.length >= 3) {
      pages.push(cur);
      cur = [];
      chars = 0;
    }
  }
  if (cur.length) pages.push(cur);
  return pages;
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
  const page = pages.find((pg) => t >= pg[0]!.startSec - 0.05 && t < pg.at(-1)!.endSec + 0.25);
  if (!page) return null;
  return (
    <div style={{ position: 'absolute', top, left: SAFE.left + 20, right: SAFE.right + 20, textAlign: 'center', fontFamily: font, fontWeight: 700, fontSize: size, lineHeight: 1.22 }}>
      {page.map((w, i) => {
        const active = t >= w.startSec && t < w.endSec;
        const spoken = t >= w.endSec;
        return (
          <span key={i} style={{ color: active ? accent : color, opacity: active || spoken ? 1 : 0.5 }}>
            {w.word}{' '}
          </span>
        );
      })}
    </div>
  );
};
