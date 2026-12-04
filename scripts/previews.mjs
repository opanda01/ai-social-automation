// Regenerates the README images from the English samples: npm run previews
import { execSync } from 'node:child_process';

const run = (cmd) => execSync('npx remotion ' + cmd, { cwd: new URL('../packages/video/', import.meta.url), stdio: 'inherit' });
const out = (name) => '../../docs/images/' + name;
const props = (name) => '--props=samples/en/' + name + '.json';

for (const [id, name, frame] of [['PsyStory', 'story', 200], ['PsyMyth', 'myth', 200], ['GeriSayim', 'countdown', 120], ['KimYalan', 'liar', 200], ['Mesajlasma', 'chat', 200]])
  run(`still src/index.ts ${id} ${out(name + '.png')} ${props(name)} --frame=${frame} --scale=0.4`);
for (const [id, name, frames] of [['PsyStory', 'story', '0-179'], ['GeriSayim', 'countdown', '60-239'], ['Mesajlasma', 'chat', '180-359']])
  run(`render src/index.ts ${id} ${out(name + '.gif')} ${props(name)} --codec=gif --frames=${frames} --every-nth-frame=3 --scale=0.25 --muted`);
run(`still src/index.ts KarakterSayfasi ${out('characters.png')} --props=samples/en/characters.json --scale=0.5`);
