// Starts a new video format: npm run new-format -- <id>   (e.g. quote-card)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const template = (name) => `import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from 'remotion';
import type { Script } from '@ro/pipeline/script';
import { SAFE } from '../../layout';

/** Starting point: one text per scene. Make it yours. */
export const ${name}: React.FC<Script> = ({ scenes }) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: '#101418', color: '#FFFFFF', fontFamily: 'system-ui, sans-serif' }}>
      {scenes.map((sc) => (
        <Sequence key={sc.id} from={Math.round(sc.startSec * fps)} durationInFrames={Math.round(sc.durationSec * fps)}>
          <AbsoluteFill style={{ justifyContent: 'center', padding: \`0 \${SAFE.right}px 0 \${SAFE.left}px\`, fontSize: 72, fontWeight: 700, textAlign: 'center' }}>
            {sc.onScreenText ?? sc.voiceover}
          </AbsoluteFill>
          {sc.audio && <Audio src={staticFile(sc.audio.src)} />}
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
`;

const sample = (id) => {
  const texts = ['Your hook goes here.', 'One idea, explained simply.', 'A second detail or example.', 'End with a question?'];
  const durations = [2.5, 7, 7, 5];
  let start = 0;
  const scenes = texts.map((text, i) => {
    const scene = { id: i === 0 ? 'kanca' : `scene${i}`, component: 'text', startSec: start, durationSec: durations[i], voiceover: text, onScreenText: text };
    start += durations[i];
    return scene;
  });
  return { formatId: id, lang: 'en', title: `Sample ${id}`, hookType: 'question', hookText: texts[0], singleIdea: texts[1], scenes, closing: texts[3], claims: [], caption: texts[0], hashtags: [] };
};

export function newFormat(root, id) {
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id)) throw new Error('The id must be lowercase words joined by dashes, e.g. quote-card');
  const name = id.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
  const paths = {
    registry: join(root, 'packages/pipeline/src/registry.ts'),
    video: join(root, 'packages/video/src/Root.tsx'),
    component: join(root, 'packages/video/src/formats', id, `${name}.tsx`),
    sample: join(root, 'packages/video/samples', `${id}.json`),
  };
  const registry = readFileSync(paths.registry, 'utf8');
  const video = readFileSync(paths.video, 'utf8');
  if (registry.includes(`'${id}':`) || new RegExp(`^\\s*${id}:`, 'm').test(registry)) throw new Error(`Format "${id}" already exists`);
  if (video.includes(`id="${name}"`) || new RegExp(`\\b${name}\\b`).test(video)) throw new Error(`The name ${name} is already used in Root.tsx`);
  if (existsSync(paths.component) || existsSync(paths.sample)) throw new Error(`Files for "${id}" already exist`);

  // Everything is computed before the first write, so a failed check leaves no half-made format.
  const nl = (s) => (s.includes('\r\n') ? '\r\n' : '\n');
  const newRegistry = registry.replace(/(export const FORMATS[^\n]*\{[\s\S]*?)(\r?\n\};)/, (_, body, end) => `${body}${nl(registry)}  '${id}': { composition: '${name}', music: 'sfx/muzik-dongu.wav' },${end}`);
  const e = nl(video);
  const composition = [
    '    <Composition',
    `      id="${name}"`,
    `      component={${name}}`,
    '      width={W}',
    '      height={H}',
    '      fps={FPS}',
    `      durationInFrames={${name}Frames(${name}Sample)}`,
    `      defaultProps={${name}Sample}`,
    '      calculateMetadata={({ props }) => {',
    '        const p = ScriptSchema.parse(props);',
    `        return { durationInFrames: ${name}Frames(p), props: p };`,
    '      }}',
    '    />',
  ].join(e);
  const declarations = [
    `import { ${name} } from './formats/${id}/${name}';`,
    `import ${name}Json from '../samples/${id}.json';`,
    `const ${name}Sample = ScriptSchema.parse(${name}Json);`,
    `const ${name}Frames = (s: typeof ${name}Sample) => Math.round(s.scenes.reduce((t, sc) => t + sc.durationSec, 0) * FPS);`,
  ].join(e);
  const newVideo = video
    .replace('export const Root', () => `${declarations}${e}${e}export const Root`)
    .replace(/\r?\n  <\/>/, () => `${e}${composition}${e}  </>`);
  if (newRegistry === registry || !newVideo.includes(composition) || !newVideo.includes(declarations)) throw new Error('registry.ts or Root.tsx has an unexpected shape; nothing was changed');

  mkdirSync(dirname(paths.component), { recursive: true });
  mkdirSync(dirname(paths.sample), { recursive: true });
  writeFileSync(paths.component, template(name));
  writeFileSync(paths.sample, JSON.stringify(sample(id), null, 2) + '\n');
  writeFileSync(paths.registry, newRegistry);
  writeFileSync(paths.video, newVideo);
  return { name, paths };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const id = process.argv[2] ?? '';
    const { name, paths } = newFormat(root, id);
    console.log(`Created ${name}:\n  ${paths.component}\n  ${paths.sample}\nAlso updated registry.ts and Root.tsx.\n`);
    console.log(`Preview:  cd packages/video && npx remotion render src/index.ts ${name} ../../renders/${id}.mp4 --props=samples/${id}.json`);
    console.log(`To use it in production, add "- id: ${id}" under formats in a niche file and put scripts in the pool.`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
