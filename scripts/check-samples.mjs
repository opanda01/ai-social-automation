// Renders one still (the middle frame) of every format's English sample: catches a format that no longer draws.
// Run: npm run check:samples   (about a minute; CI runs it on all three systems)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORMATS } from './demo-formats.mjs';

const dir = mkdtempSync(join(tmpdir(), 'sib-samples-'));
const cwd = new URL('../packages/video/', import.meta.url);
const bad = [];
try {
  for (const [name, comp] of Object.entries(FORMATS)) {
    const png = join(dir, `${name}.png`);
    try {
      // frame 60 is inside every sample (all are 20 s or longer)
      execFileSync(process.execPath, [fileURLToPath(new URL('../node_modules/@remotion/cli/remotion-cli.js', import.meta.url)), 'still', 'src/index.ts', comp, png, `--props=samples/en/${name}.json`, '--frame=60'], { cwd, stdio: 'pipe' });
      if (!existsSync(png) || statSync(png).size < 5_000) bad.push(`${name}: the picture is missing or nearly empty`);
      else console.log(`  ok  ${name} (${comp})`);
    } catch (e) {
      bad.push(`${name}: ${String(e.stderr ?? e.message).split('\n').filter(Boolean).slice(-3).join(' | ')}`);
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (bad.length) {
  console.error(`\n${bad.length} sample(s) failed:\n- ${bad.join('\n- ')}`);
  process.exit(1);
}
console.log('\nAll samples draw.');
