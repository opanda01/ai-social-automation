// Fresh puzzle video, no API key or database: npm run puzzle -- [countdown|liar] [en|tr] [seed] [theme]
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generatePuzzleScript } from '../puzzles/generate.js';
import { formatDefinition } from '../registry.js';
import { ThemeNameSchema } from '../themes.js';

const IDS: Record<string, string> = { countdown: 'geri-sayim', liar: 'kim-yalan-soyluyor' };
const [kind = 'countdown', lang = 'en', seedArg, theme = 'classic'] = process.argv.slice(2);
const seed = seedArg === undefined ? Math.floor(Math.random() * 1_000_000) : Number(seedArg);
if (!Object.hasOwn(IDS, kind) || (lang !== 'en' && lang !== 'tr') || !Number.isInteger(seed) || !ThemeNameSchema.safeParse(theme).success) {
  console.error('Usage: npm run puzzle -- [countdown|liar] [en|tr] [seed] [' + ThemeNameSchema.options.join('|') + ']');
  process.exit(1);
}
const root = new URL('../../../../', import.meta.url);
const name = `puzzle-${kind}-${lang}-${seed}${theme === 'classic' ? '' : `-${theme}`}`;
const { script } = generatePuzzleScript(IDS[kind]!, seed, new Set(), lang);
mkdirSync(new URL('renders/', root), { recursive: true });
writeFileSync(new URL(`renders/${name}.json`, root), JSON.stringify({ ...script, theme }, null, 2) + '\n');
execSync(`npx remotion render src/index.ts ${formatDefinition(IDS[kind]!).composition} ../../renders/${name}.mp4 --props=../../renders/${name}.json`, {
  cwd: new URL('packages/video/', root),
  stdio: 'inherit',
});
console.log(`\nDone: ${fileURLToPath(new URL(`renders/${name}.mp4`, root))} (seed ${seed})`);
