import { loadFont as loadInter } from '@remotion/google-fonts/InterTight';
import { loadFont as loadFraunces } from '@remotion/google-fonts/Fraunces';
import { loadFont as loadLora } from '@remotion/google-fonts/Lora';

// niches/psikoloji.yaml → brand ile aynı değerler
const inter = loadInter('normal', { weights: ['500', '700'], subsets: ['latin', 'latin-ext'] });

/** Psikoloji hesabının ana teması (§3.1). */
export const theme = {
  bg: '#14161F',
  text: '#F4F1EA',
  accent: '#FF6B4A',
  secondary: '#7C8CFF',
  font: `${inter.fontFamily}, system-ui, sans-serif`,
} as const;

const fraunces = loadFraunces('normal', { weights: ['600', '800'], subsets: ['latin', 'latin-ext'] });
const lora = loadLora('normal', { weights: ['500', '700'], subsets: ['latin', 'latin-ext'] });

/**
 * Hikâye Anlatımı formatının istisna teması (§10.1, yaml brand.rules):
 * eski kâğıt zemin, koyu kahve çizgi, tek vurgu bordo.
 */
export const storyTheme = {
  paper: '#EFE3C8',
  paperDark: '#D9C9A3',
  ink: '#3B2A1E',
  inkSoft: '#6B5744',
  accent: '#8B1E1E',
  sun: '#C98A2B',
  display: `${fraunces.fontFamily}, Georgia, serif`,
  body: `${lora.fontFamily}, Georgia, serif`,
} as const;
