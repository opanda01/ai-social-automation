import { z } from 'zod';

/**
 * Color themes per template family. Add one here and it works everywhere.
 * Puzzle themes are all dark: the character and object drawings use light strokes.
 */
const classic = {
  bg: '#0E0E0E', accent: '#FFD23F', accentShade: '#B8921F', text: '#FFFFFF',
  correct: '#3DDC97', correctShade: '#1F8F62', muted: '#8A8A8A', wrong: '#FF5A5A',
  track: '#262626', panel: '#1C1C1C', card: '#1A1A1A', line: '#2E2E2E', edge: '#333333',
};
export type PuzzleColors = typeof classic;

export const PUZZLE_THEMES = {
  classic,
  ocean: { ...classic, bg: '#07161F', accent: '#4FD8FF', accentShade: '#2291B3', muted: '#7F9AAA', track: '#14303F', panel: '#0F2533', card: '#0E2230', line: '#1E4052', edge: '#25495C' },
  grape: { ...classic, bg: '#150F24', accent: '#FF8AD1', accentShade: '#B34F8C', muted: '#968BAE', track: '#2C2147', panel: '#221938', card: '#201735', line: '#3A2C5C', edge: '#433468' },
  forest: { ...classic, bg: '#0C1712', accent: '#FFB454', accentShade: '#B37627', muted: '#86A093', track: '#1D3127', panel: '#16261E', card: '#15241C', line: '#294336', edge: '#304D3E' },
} satisfies Record<string, PuzzleColors>;

const parchment = { paper: '#EFE3C8', paperDark: '#D9C9A3', ink: '#3B2A1E', inkSoft: '#6B5744', accent: '#8B1E1E', sun: '#C98A2B', card: '#F7EED8' };
/** Paper themes of the story template and the illustrated myth template. */
export const STORY_THEMES = {
  parchment,
  ivory: { ...parchment, paper: '#F4F1EA', paperDark: '#D8D2C4', ink: '#22252B', inkSoft: '#565B66', accent: '#1F4E8C', card: '#FFFDF8' },
  sage: { ...parchment, paper: '#DFE6D5', paperDark: '#BFCBB0', ink: '#233025', inkSoft: '#4F5F50', accent: '#8A4B1F', card: '#EDF2E6' },
} satisfies Record<string, typeof parchment>;

const peach = { bg: '#FFF4E8', ink: '#2B2D42', pink: '#EF476F', teal: '#06D6A0', soft: '#8D8FA3' };
/** Chat template themes. */
export const CHAT_THEMES = {
  peach,
  mint: { ...peach, bg: '#E9FBF3', pink: '#E8590C', teal: '#4CC9F0' },
  lavender: { ...peach, bg: '#F1ECFF', pink: '#7B2CBF', teal: '#FFB703' },
} satisfies Record<string, typeof peach>;

/** The named theme of a family, or its default (first) theme if the name belongs to another family. */
export function themeOf<C>(family: Record<string, C>, name: string | undefined): C {
  return name !== undefined && Object.hasOwn(family, name) ? family[name]! : Object.values(family)[0]!;
}

/** Template code uses var(--ro-<prefix>-<color>); the video's root element sets the values. */
export function cssColors<C extends Record<string, string>>(prefix: string, family: Record<string, C>) {
  const entries = (colors: C, value: (key: string, color: string) => [string, string]) => Object.fromEntries(Object.entries(colors).map(([k, c]) => value(k, c)));
  const fallback = themeOf(family, undefined);
  return {
    colors: entries(fallback, (k, c) => [k, `var(--ro-${prefix}-${k}, ${c})`]) as C,
    vars: (name?: string) => entries(themeOf(family, name), (k, c) => [`--ro-${prefix}-${k}`, c]),
  };
}

export type ThemeName = keyof typeof PUZZLE_THEMES | keyof typeof STORY_THEMES | keyof typeof CHAT_THEMES;
export const ThemeNameSchema = z.enum([PUZZLE_THEMES, STORY_THEMES, CHAT_THEMES].flatMap((f) => Object.keys(f)) as [ThemeName, ...ThemeName[]]);
