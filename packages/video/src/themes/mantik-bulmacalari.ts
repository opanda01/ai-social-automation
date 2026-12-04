import { PUZZLE_THEMES, cssColors } from '@ro/pipeline/themes';
import { loadFont } from '@remotion/google-fonts/SpaceGrotesk';

// niches/mantik-bulmacalari.yaml → brand ile aynı değerler
const { fontFamily } = loadFont('normal', { weights: ['500', '700'], subsets: ['latin', 'latin-ext'] });

const palette = cssColors('p', PUZZLE_THEMES);

/** Colors resolve to CSS variables set on the video's root element (see themeVars). */
export const theme = { ...palette.colors, font: `${fontFamily}, system-ui, sans-serif` };
export const themeVars = palette.vars;
