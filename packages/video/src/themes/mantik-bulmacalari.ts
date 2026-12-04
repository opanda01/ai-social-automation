import { PUZZLE_THEMES, type PuzzleColors, type ThemeName } from '@ro/pipeline/themes';
import { loadFont } from '@remotion/google-fonts/SpaceGrotesk';

// niches/mantik-bulmacalari.yaml → brand ile aynı değerler
const { fontFamily } = loadFont('normal', { weights: ['500', '700'], subsets: ['latin', 'latin-ext'] });

const keys = Object.keys(PUZZLE_THEMES.classic) as (keyof PuzzleColors)[];

/** Colors resolve to CSS variables set on the video's root element (see themeVars). */
export const theme = {
  ...(Object.fromEntries(keys.map((k) => [k, `var(--ro-${k}, ${PUZZLE_THEMES.classic[k]})`])) as PuzzleColors),
  font: `${fontFamily}, system-ui, sans-serif`,
};

export const themeVars = (name: ThemeName = 'classic') =>
  Object.fromEntries(keys.map((k) => [`--ro-${k}`, PUZZLE_THEMES[name][k]]));
