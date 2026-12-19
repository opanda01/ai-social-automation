// One-command demo, no API key or database: npm run demo [-- story|myth|countdown|liar|chat|steps|expectation|quiz|cubes|narration|pair]
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const FORMATS = { story: 'PsyStory', myth: 'PsyMyth', countdown: 'GeriSayim', liar: 'KimYalan', chat: 'Mesajlasma', steps: 'AdimAdim', expectation: 'BeklentiGercek', quiz: 'Yarisma', cubes: 'KupSayma', narration: 'Anlati', pair: 'CiftAnlati' };
const name = process.argv[2] ?? 'story';
if (!Object.hasOwn(FORMATS, name)) {
  console.error(`Unknown format "${name}". Choose one of: ${Object.keys(FORMATS).join(', ')}`);
  process.exit(1);
}
const out = `renders/demo-${name}.mp4`;
console.log(`Rendering the "${name}" sample. The first run may download a headless browser.`);
execSync(`npx remotion render src/index.ts ${FORMATS[name]} ../../${out} --props=samples/en/${name}.json`, {
  cwd: new URL('../packages/video/', import.meta.url),
  stdio: 'inherit',
});
console.log(`\nDone: ${fileURLToPath(new URL('../' + out, import.meta.url))}`);
