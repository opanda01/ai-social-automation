// Proves the published package works: build -> npm pack -> install in an empty project -> make a video.
// Also compiles a TypeScript file against the shipped types. Run: npm run smoke:library
// With --voice it also makes a voiced video with a fake voice (downloads the ~140 MB word-timing model once).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' && cmd === npm }); // a shell only for npm.cmd: it would split "C:\\Program Files"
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
    `import { ChatterboxProvider, GeminiImages, GoogleProvider, OpenverseImages, bestOfN, createStudio, createVideo, registerFormat, registerVoice, voiceRouter, type ImageProvider, type TtsProvider, type CreateVideoOptions } from 'social-inter-box';
const o: CreateVideoOptions = { puzzle: 'liar', out: 'x.mp4' };
const p: TtsProvider = { id: 'x', voiceId: 'x', license: 'x', publishable: false, synthesize: async () => {} };
registerVoice('x', () => p);
registerFormat('my-chat', { composition: 'Mesajlasma', music: 'sfx/cift-dongu.wav' });
void createVideo(o);
const studio = createStudio({ budget: { monthlyUsd: 5, unitLimits: { x: 1000 } } });
void studio.createVideo(o);
void studio.budget?.ledger.total('2026-12');
void voiceRouter({ default: bestOfN(p, { n: 2, judge: async () => 1 }), speakers: { a: p } });
void new GoogleProvider('en-US-Wavenet-D', { apiKey: 'k' }).estimateUsd(10);
void new ChatterboxProvider({ reference: 'me.wav', publishable: true }).close();
const pic: ImageProvider = new GeminiImages({ apiKey: 'k', usdPerImage: 0.05 });
void createStudio({ images: { generate: pic, search: new OpenverseImages() } }).createVideo({ ...o, background: { query: 'forest', dim: 0.5 } }).then((v) => v.credits[0]?.length);
`,
  );
  run(process.execPath, [join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '--noEmit', '--strict', '--skipLibCheck', '--module', 'nodenext', '--moduleResolution', 'nodenext', '--target', 'es2022', 'use.ts'], app);

  // 1b) the command line starts and its checks pass on a clean machine
  run(process.execPath, [join(app, 'node_modules', 'social-inter-box', 'dist', 'cli.js'), 'doctor', '--home', join(app, '.sib-doctor')], app);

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
  // 2b) `init` writes a project whose own example script works, and the 3D puzzle renders from the packed templates
  const cli = join(app, 'node_modules', 'social-inter-box', 'dist', 'cli.js');
  run(process.execPath, [cli, 'init', '.'], app);
  run(process.execPath, ['make-video.mjs'], app);
  if (statSync(join(app, 'video.mp4')).size < 100_000) throw new Error('the init example made no video');
  writeFileSync(
    join(app, 'cubes.mjs'),
    `import { createVideo } from 'social-inter-box';
const v = await createVideo({ puzzle: 'cubes', language: 'en', seed: 4, out: 'cubes.mp4' });
if (!v.publishable || v.issues.length) throw new Error('unexpected: ' + JSON.stringify(v.issues));
`,
  );
  run(process.execPath, ['cubes.mjs'], app);
  if (statSync(join(app, 'cubes.mp4')).size < 100_000) throw new Error('the cubes video is too small');
  console.log('init + cubes ok');
  // 3) a background picture: a fake image generator (a tiny PNG made on the spot), budget-counted and cached
  writeFileSync(
    join(app, 'bg.mjs'),
    `import { writeFileSync } from 'node:fs';
import { createStudio, monthKey } from 'social-inter-box';
// a valid 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
let drawn = 0;
const generate = { id: 'fake-pic', cacheKey: 'v1', estimateUsd: () => 0.04, generate: async (_p, base) => { drawn++; writeFileSync(base + '.png', PNG);
  return { file: base + '.png', mime: 'image/png', source: 'generated', provider: 'fake-pic', license: 'test', aiGenerated: true, publishable: true, costUsd: 0.04 }; } };
const studio = createStudio({ images: { generate }, budget: { monthlyUsd: 1 } });
const a = await studio.createVideo({ puzzle: 'liar', language: 'en', seed: 2, background: { prompt: 'a calm lake' }, out: 'bg.mp4' });
if (!a.aiGenerated || !a.script.backdrop?.aiGenerated) throw new Error('the AI flag did not reach the video');
const b = await studio.createVideo({ puzzle: 'liar', language: 'en', seed: 2, background: { prompt: 'a calm lake' }, out: 'bg2.mp4' });
if (drawn !== 1 || !b.background?.fromCache) throw new Error('the picture was drawn twice: ' + drawn);
const used = await studio.budget.ledger.total(monthKey(new Date()), 'fake-pic');
if (used.units !== 1) throw new Error('expected 1 picture recorded: ' + JSON.stringify(used));
`,
  );
  run(process.execPath, ['bg.mjs'], app);
  console.log(`background ok: ${statSync(join(app, 'bg.mp4')).size} bytes`);

  if (process.argv.includes('--voice')) {
    writeFileSync(
      join(app, 'voiced.mjs'),
      `import { writeFileSync } from 'node:fs';
import { bestOfN, createStudio, monthKey, registerVoice, voiceRouter } from 'social-inter-box';
// A fake voice: 1.5 s of silence as a WAV file (16 kHz, mono, 16-bit)
const wav = (sec) => { const n = Math.round(16000 * sec) * 2; const b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b; };
const fake = { id: 'fake', voiceId: 'x', license: 'test', publishable: false, synthesize: async (_t, out) => writeFileSync(out, wav(1.5)) };
// a router around a best-of-2 voice: both are used by the packaged build
registerVoice('fake', () => voiceRouter({ default: bestOfN(fake, { n: 2, judge: async () => 1 }), speakers: {} }));
const studio = createStudio({ budget: { unitLimits: { fake: 100000 } } });
const v = await studio.createVideo({ puzzle: 'liar', language: 'en', seed: 5, voice: 'fake', out: 'voiced.mp4', log: console.log });
const used = await studio.budget.ledger.total(monthKey(new Date()), 'fake');
if (!(used.units > 0)) throw new Error('the characters were not written down: ' + JSON.stringify(used));
if (v.publishable) throw new Error('a non-publishable voice must give publishable: false');
if (!v.script.scenes.some((s) => s.audio)) throw new Error('no audio in scenes');
`,
    );
    run(process.execPath, ['voiced.mjs'], app);
    const vs = statSync(join(app, 'voiced.mp4')).size;
    if (vs < 100_000) throw new Error(`voiced video too small: ${vs} bytes`);
    console.log(`voiced ok: voiced.mp4 ${(vs / 1e6).toFixed(2)} MB`);
  }
  console.log(`smoke ok: video.mp4 ${(size / 1e6).toFixed(2)} MB`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
