import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const MAKE_VIDEO = (lang: 'en' | 'tr') => `// Run: node make-video.mjs
// Your first video: a puzzle made by code, no keys, no voice. Open video.mp4 when it ends.
import { createVideo } from 'social-inter-box';

const video = await createVideo({
  puzzle: 'countdown',           // also: 'liar', 'cubes'
  language: '${lang}',
  out: 'video.mp4',
  // voice: 'google',            // add a voice later: needs GOOGLE_API_KEY (see .env.example)
});
console.log(video.path, video.publishable ? '(ok to publish)' : '(check the licenses first)');
`;

const ENV_EXAMPLE = `# Copy to .env and fill in only what you use. Nothing is needed for silent puzzle videos.
# Never commit .env.
GOOGLE_API_KEY=
PEXELS_API_KEY=
FAL_KEY=
ANTHROPIC_API_KEY=
`;

const IGNORE = ['.social-inter-box/', '.env', '*.mp4'];

export interface InitResult {
  created: string[];
  skipped: string[];
}

/**
 * Sets up a folder for a new project: an example script, a key list and ignore rules.
 * Never overwrites: a file that is already there is left alone and reported as skipped.
 * `.gitignore` is the one exception: missing lines are appended.
 */
export function initProject(dir: string, opts: { language?: 'en' | 'tr' } = {}): InitResult {
  const out: InitResult = { created: [], skipped: [] };
  const put = (name: string, text: string) => {
    const file = join(dir, name);
    if (existsSync(file)) return void out.skipped.push(name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    out.created.push(name);
  };
  mkdirSync(dir, { recursive: true });
  put('make-video.mjs', MAKE_VIDEO(opts.language ?? 'en'));
  put('.env.example', ENV_EXAMPLE);

  const ignoreFile = join(dir, '.gitignore');
  const have = existsSync(ignoreFile) ? readFileSync(ignoreFile, 'utf8') : '';
  const lines = have.split(/\r?\n/).map((l) => l.trim());
  const add = IGNORE.filter((l) => !lines.includes(l));
  if (add.length) {
    writeFileSync(ignoreFile, `${have}${have && !have.endsWith('\n') ? '\n' : ''}${add.join('\n')}\n`);
    out.created.push('.gitignore');
  } else out.skipped.push('.gitignore');

  const pkg = join(dir, 'package.json');
  if (!existsSync(pkg)) {
    writeFileSync(pkg, `${JSON.stringify({ name: 'my-videos', private: true, type: 'module', dependencies: {} }, null, 2)}\n`);
    out.created.push('package.json');
  } else out.skipped.push('package.json');
  return out;
}
