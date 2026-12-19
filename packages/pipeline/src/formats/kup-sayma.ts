import type { Script } from '../script.js';
import type { PuzzleLang } from '../puzzles/sequence-gen.js';

/**
 * "How many cubes?" (template KupSayma, 3D). A stack of cubes seen from the side; some are hidden behind others.
 * Flow: hook, 8 s to think (countdown), the camera swings to the top, columns are counted one by one, the answer.
 * Made by code: a grid of column heights that never grows toward the front or the right, so every column's top is visible
 * and only the cubes underneath are hidden (one clear answer).
 */
export const FORMAT_ID = 'kup-sayma';

/** heights[row][column]: cubes in that square. Row 0 is at the back; no cube floats. */
export type Heights = number[][];

export const total = (h: Heights) => h.flat().reduce((a, b) => a + b, 0);

/** Filled columns, back to front (the counting order). */
export const columns = (h: Heights) => h.flatMap((row, r) => row.map((v, c) => ({ r, c, h: v }))).filter((x) => x.h > 0);

/** Only one answer is possible when heights never grow toward the front or the right. */
export function heightsIssues(h: Heights): string[] {
  const out: string[] = [];
  if (h.length < 3 || h.length > 5) out.push('The grid must be 3 to 5 squares wide');
  h.forEach((row, r) => {
    if (row.length !== h.length) out.push('The grid must be square');
    row.forEach((v, c) => {
      if (!Number.isInteger(v) || v < 0 || v > 5) out.push(`(${r},${c}) must be a whole number from 0 to 5`);
      if (c > 0 && v > row[c - 1]!) out.push(`(${r},${c}) is higher than the square to its left`);
      if (r > 0 && v > h[r - 1]![c]!) out.push(`(${r},${c}) is higher than the square behind it`);
    });
  });
  return out;
}

/** A random valid grid with enough cubes to be a puzzle (12 or more, and some hidden). */
export function generateHeights(r: () => number, size = 4): Heights {
  for (let attempt = 0; attempt < 200; attempt++) {
    const h: Heights = [];
    for (let row = 0; row < size; row++) {
      h.push([]);
      for (let col = 0; col < size; col++) {
        const cap = Math.min(row === 0 ? 5 : h[row - 1]![col]!, col === 0 ? 5 : h[row]![col - 1]!);
        const floor = Math.max(0, cap - 2); // stay close to the cap: tall, tidy stacks
        h[row]!.push(floor + Math.floor(r() * (cap - floor + 1)));
      }
    }
    const n = total(h);
    if (h[0]![0]! >= 3 && n >= 12 && n <= 30 && heightsIssues(h).length === 0) return h;
  }
  return [[4, 3, 2, 1], [3, 3, 1, 1], [2, 1, 1, 0], [1, 1, 0, 0]];
}

const TEXT = {
  tr: { hook: 'KAÇ KÜP VAR?', caption: ['Görünmeyenleri de say! Cevabı yorumlara yaz.', 'Bulmaca bilgisayarla üretildi; tek cevabı var.'], hashtags: ['#bulmaca', '#küp', '#zeka'] },
  en: { hook: 'HOW MANY CUBES?', caption: ['Count the hidden ones too! Put your answer in the comments.', 'Made by code; it has exactly one answer.'], hashtags: ['#puzzle', '#cubes', '#brainteaser'] },
} as const;

/** Scene lengths (s): hook, think, camera swing, counting, answer. Together 21 s. */
export const DURATIONS = { hook: 2.5, think: 5.5, reveal: 3, count: 6, answer: 4 } as const;

export function buildCubesScript(heights: Heights, lang: PuzzleLang = 'tr'): Script {
  const issues = heightsIssues(heights);
  if (issues.length) throw new Error(issues.join('; '));
  const t = TEXT[lang];
  let cursor = 0;
  const scenes: Script['scenes'] = [];
  const add = (id: string, component: string, durationSec: number, props: Record<string, unknown>) => {
    scenes.push({ id, component, startSec: Math.round(cursor * 10) / 10, durationSec, voiceover: '', props, aiGenerated: false });
    cursor += durationSec;
  };
  add('hook', 'cubes-hook', DURATIONS.hook, { heights });
  add('think', 'cubes-think', DURATIONS.think, {});
  add('reveal', 'cubes-reveal', DURATIONS.reveal, {});
  add('count', 'cubes-count', DURATIONS.count, {});
  add('answer', 'cubes-answer', DURATIONS.answer, {});
  return {
    formatId: FORMAT_ID,
    ...(lang === 'en' ? { lang } : {}),
    title: t.hook,
    hookType: 'challenge',
    hookText: t.hook,
    singleIdea: `${total(heights)} cubes`,
    scenes,
    closing: t.hook,
    claims: [],
    caption: t.caption.join('\n\n'),
    hashtags: [...t.hashtags],
  };
}

/** Kept for repeat checks: the same grid is the same puzzle. */
export const heightsHash = (h: Heights) => `cubes:${h.map((row) => row.join('')).join('/')}`;
