import { loadFont } from '@remotion/google-fonts/SpaceGrotesk';

// niches/mantik-bulmacalari.yaml → brand ile aynı değerler
const { fontFamily } = loadFont('normal', { weights: ['500', '700'], subsets: ['latin', 'latin-ext'] });

export const theme = {
  bg: '#0E0E0E',
  accent: '#FFD23F',
  text: '#FFFFFF',
  correct: '#3DDC97',
  muted: '#8A8A8A',
  font: `${fontFamily}, system-ui, sans-serif`,
} as const;
