import React from 'react';
import { spring } from 'remotion';
import type { WordTiming } from '../formats/hikaye-anlatimi/props';

/** Caption groups: at most 2 words and 13 letters; punctuation closes a group. */
export function wordGroups(words: WordTiming[]): WordTiming[][] {
  const groups: WordTiming[][] = [];
  for (const w of words) {
    const last = groups.at(-1);
    const prev = last?.at(-1);
    if (last && prev && last.length < 2 && !/[.,?!:;]$/.test(prev.word) && prev.word.length + w.word.length <= 13) last.push(w);
    else groups.push([w]);
  }
  return groups;
}

export interface PopCaptionProps {
  words: WordTiming[];
  /** Seconds since the video began. */
  sec: number;
  frame: number;
  fps: number;
  font: string;
  top: number;
  size: number;
  /** The word being said, the other words, and the outline round them. */
  active: string;
  base?: string;
  stroke: string;
  /** Outline width (px) and whether the text is shown in capitals. */
  strokeWidth?: number;
  upper?: boolean;
  /** Lang for capitals (Turkish dotted I). */
  lang?: 'tr' | 'en';
  /** Shake and tilt, for an angry line. */
  shake?: boolean;
}

/** One or two big outlined words at a time; the word being said is highlighted and each group "pops" in. */
export const PopCaption: React.FC<PopCaptionProps> = ({ words, sec, frame, fps, font, top, size, active, base = '#FFFFFF', stroke, strokeWidth = 16, upper = false, lang = 'tr', shake }) => {
  const groups = React.useMemo(() => wordGroups(words), [words]);
  let g: WordTiming[] | undefined;
  for (const x of groups) if (x[0]!.startSec - 0.05 <= sec) g = x;
  if (!g || sec > g.at(-1)!.endSec + 0.5) return null;
  const pop = spring({ frame: frame - Math.round((g[0]!.startSec - 0.05) * fps), fps, config: { damping: 12, stiffness: 260, mass: 0.6 } });
  const current = g.reduce((acc, w, k) => (sec >= w.startSec ? k : acc), 0);
  const wobble = shake ? Math.sin(sec * 48) * 7 * Math.max(0.25, 1 - (sec - g[0]!.startSec) * 1.5) : 0;
  return (
    <div style={{ position: 'absolute', top, left: 50, right: 50, textAlign: 'center', fontFamily: font, fontSize: size, lineHeight: 1.1, transform: `translateX(${wobble}px) rotate(${shake ? -3 : 0}deg) scale(${0.8 + 0.2 * pop})` }}>
      {g.map((w, k) => {
        const text = w.word.replace(/[,;:"“”]/g, '');
        return (
          <span key={k} style={{ color: k === current ? active : base, WebkitTextStroke: `${strokeWidth}px ${stroke}`, paintOrder: 'stroke fill', textShadow: '0 8px 14px rgba(40,20,10,0.35)', marginRight: k < g!.length - 1 ? '0.25em' : 0, display: 'inline-block' }}>
            {upper ? text.toLocaleUpperCase(lang === 'en' ? 'en' : 'tr-TR') : text}
          </span>
        );
      })}
    </div>
  );
};
