import { z } from 'zod';

/**
 * Color themes for the puzzle templates (countdown, liar). Add one here and it works everywhere.
 * All are dark: the character and object drawings use light strokes.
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

export type ThemeName = keyof typeof PUZZLE_THEMES;
export const ThemeNameSchema = z.enum(Object.keys(PUZZLE_THEMES) as [ThemeName, ...ThemeName[]]);
