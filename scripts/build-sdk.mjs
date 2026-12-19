// Builds the publishable library into packages/sdk/release:
//   dist/index.js   one file; the @ro/* workspace packages are bundled in, real dependencies stay external
//   dist/remotion/  video templates compiled once here, so users never compile them
//   package.json    generated; dependencies are the externals the bundle really imports
// Run: npm run build:sdk   (typecheck first: it builds the workspace packages this reads)
import { build } from 'esbuild';
import { bundle } from '@remotion/bundler';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'packages', 'sdk', 'release');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const NAME = 'social-inter-box';
const VERSION = read('packages/sdk/package.json').version === '0.0.0' ? '0.1.0-dev.0' : read('packages/sdk/package.json').version;

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'dist'), { recursive: true });

// 1) The code
const externals = new Set();
const keepExternal = {
  name: 'keep-external',
  setup(b) {
    b.onResolve({ filter: /^[^./]/ }, (a) => {
      if (a.kind === 'entry-point' || /^[A-Za-z]:[\\/]/.test(a.path) || a.path.startsWith('@ro/') || a.path.startsWith('node:')) return undefined;
      externals.add(a.path.startsWith('@') ? a.path.split('/').slice(0, 2).join('/') : a.path.split('/')[0]);
      return { path: a.path, external: true };
    });
  },
};
await build({
  entryPoints: [join(root, 'packages/sdk/src/index.ts'), join(root, 'packages/sdk/src/cli.ts')],
  outdir: join(out, 'dist'),
  splitting: true,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  plugins: [keepExternal],
  logLevel: 'warning',
});

cpSync(join(root, 'packages/tts/python'), join(out, 'dist', 'python'), { recursive: true });

// 2) The templates (compiled here, copied by the library into the user's folder at first use)
const video = join(root, 'packages', 'video');
const tpl = join(out, 'dist', 'remotion');
await bundle({ entryPoint: join(video, 'src', 'index.ts'), rootDir: video, publicDir: join(video, 'public'), outDir: tpl });
const drop = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) drop(join(dir, e.name));
    else if (e.name.endsWith('.map') && e.name !== 'bundle.js.map') rmSync(join(dir, e.name));
  }
};
drop(tpl);
writeFileSync(join(tpl, '.build-id'), `${Date.now().toString(36)}\n`);

// 3) package.json: versions come from the workspace packages' own declarations
const wanted = new Map();
for (const dir of readdirSync(join(root, 'packages'))) {
  let pj;
  try { pj = read(`packages/${dir}/package.json`); } catch { continue; }
  for (const [n, v] of Object.entries({ ...pj.dependencies })) if (!n.startsWith('@ro/') && !wanted.has(n)) wanted.set(n, v);
}
// Loaded only when a feature needs it (dynamic import): users who do not use it never install it
const OPTIONAL = new Set(['@anthropic-ai/sdk']);
const dependencies = {};
const peerDependencies = {};
for (const n of [...externals].sort()) {
  const v = wanted.get(n);
  if (!v) throw new Error(`The bundle imports "${n}" but no workspace package declares it`);
  (OPTIONAL.has(n) ? peerDependencies : dependencies)[n] = v;
}
const peerDependenciesMeta = Object.fromEntries(Object.keys(peerDependencies).map((n) => [n, { optional: true }]));
writeFileSync(
  join(out, 'package.json'),
  `${JSON.stringify(
    {
      name: NAME,
      version: VERSION,
      description: 'Make short vertical videos from code: templates, voices and more.',
      license: 'MIT',
      type: 'module',
      main: './dist/index.js',
      bin: { 'social-inter-box': './dist/cli.js' },
      types: './dist/index.d.ts',
      exports: { '.': { types: './dist/index.d.ts', default: './dist/index.js' } },
      files: ['dist', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md'],
      engines: { node: '>=22' },
      repository: { type: 'git', url: 'git+https://github.com/opanda01/ai-social-automation.git' },
      dependencies,
      ...(Object.keys(peerDependencies).length ? { peerDependencies, peerDependenciesMeta } : {}),
    },
    null,
    2,
  )}\n`,
);
cpSync(join(root, 'packages/sdk/types/index.d.ts'), join(out, 'dist', 'index.d.ts'));
for (const f of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) cpSync(join(root, f), join(out, f));
writeFileSync(join(out, 'README.md'), `# ${NAME}\n\nSee docs/library.md in the repository.\n`);
console.log(`built ${NAME}@${VERSION}: ${[...externals].sort().join(', ')}`);
