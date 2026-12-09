// Spike: can a pre-built Remotion bundle (a static folder) render a video without compiling templates?
import { cpSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { buildScript } from '@ro/sdk';
import { silentScript } from '@ro/production/silent';
import { formatDefinition } from '@ro/pipeline';

const root = resolve(import.meta.dirname, '..');
const prebuilt = join(root, '.cache', 'spike', 'bundle');
const video = join(root, 'packages', 'video');

let t = Date.now();
rmSync(prebuilt, { recursive: true, force: true });
await bundle({ entryPoint: join(video, 'src', 'index.ts'), rootDir: video, publicDir: join(video, 'public'), outDir: prebuilt });
console.log(`bundle built in ${((Date.now() - t) / 1000).toFixed(1)}s`);

// Render from a COPY, as the library would (so per-render files can be added to it)
const work = join(root, '.cache', 'spike', 'work');
rmSync(work, { recursive: true, force: true });
t = Date.now();
cpSync(prebuilt, work, { recursive: true });
console.log(`copy ${((Date.now() - t) / 1000).toFixed(1)}s`);

const script = silentScript(buildScript({ puzzle: 'countdown', language: 'en', seed: 7 }));
const id = formatDefinition(script.formatId).composition;
const inputProps = script as unknown as Record<string, unknown>;
t = Date.now();
const composition = await selectComposition({ serveUrl: work, id, inputProps });
const out = join(root, '.cache', 'spike', 'spike.mp4');
await renderMedia({ serveUrl: work, composition, inputProps, codec: 'h264', outputLocation: out });
console.log(`render ${((Date.now() - t) / 1000).toFixed(1)}s -> ${out} ${(statSync(out).size / 1e6).toFixed(2)} MB`);
