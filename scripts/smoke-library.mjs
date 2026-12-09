// Proves the published package works: build -> npm pack -> install in an empty project -> make a video.
// Also compiles a TypeScript file against the shipped types. Run: npm run smoke:library
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
const dir = mkdtempSync(join(tmpdir(), 'sib-smoke-'));

try {
  run(process.execPath, [join(root, 'scripts', 'build-sdk.mjs')], root);
  const release = join(root, 'packages', 'sdk', 'release');
  run(npm, ['pack', '--pack-destination', dir], release);
  const tgz = readdirSync(dir).find((f) => f.endsWith('.tgz'));

  const app = join(dir, 'app');
  mkdirSync(app);
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'smoke', private: true, type: 'module' }));
  run(npm, ['install', '--no-audit', '--no-fund', join(dir, tgz)], app);

  // 1) types: a consumer's TypeScript compiles against the shipped .d.ts
  writeFileSync(
    join(app, 'use.ts'),
    `import { createVideo, registerVoice, type TtsProvider, type CreateVideoOptions } from 'social-inter-box';
const o: CreateVideoOptions = { puzzle: 'liar', out: 'x.mp4' };
const p: TtsProvider = { id: 'x', voiceId: 'x', license: 'x', publishable: false, synthesize: async () => {} };
registerVoice('x', () => p);
void createVideo(o);
`,
  );
  run(process.execPath, [join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '--noEmit', '--strict', '--skipLibCheck', '--module', 'nodenext', '--moduleResolution', 'nodenext', '--target', 'es2022', 'use.ts'], app);

  // 2) a real video
  writeFileSync(
    join(app, 'make.mjs'),
    `import { createVideo } from 'social-inter-box';
const v = await createVideo({ puzzle: 'countdown', language: 'en', seed: 3, out: 'video.mp4' });
if (!v.publishable || v.issues.length) throw new Error('unexpected: ' + JSON.stringify(v.issues));
`,
  );
  run(process.execPath, ['make.mjs'], app);
  const size = statSync(join(app, 'video.mp4')).size;
  if (size < 100_000) throw new Error(`video too small: ${size} bytes`);
  console.log(`smoke ok: video.mp4 ${(size / 1e6).toFixed(2)} MB`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
