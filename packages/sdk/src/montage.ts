import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { MontageDraft, montageIssues, montageToScript, type Clip } from '@ro/pipeline/formats/klip-montaj';
import type { Script } from '@ro/pipeline/script';
import { ffmpeg, ffmpegEnv } from '@ro/tts';

/** The texts and clips of a clip montage (3-4 clips, no speech). */
export interface MontageSpec {
  /** Video files, in order (mp4, mov or webm). Each is copied into the work folder once. */
  clips: string[];
  /** Text over the first clip: at most 6 words. */
  hook: string;
  /** Short texts over the middle clips, in order. */
  texts?: string[];
  /** Text on the last clip. */
  closing: string;
  title?: string;
  caption?: string;
  hashtags?: string[];
  /** The clips were made by an AI model (the platform's AI label applies). Default: false. */
  aiGenerated?: boolean;
}

export interface ClipInfo {
  durationSec: number;
  width: number;
  height: number;
}

/** What `ffmpeg -i file` says about a video: its length and picture size (Remotion's ffmpeg has no ffprobe). */
export function parseClipInfo(ffmpegOutput: string): ClipInfo | undefined {
  const dur = /Duration: (\d+):(\d+):([\d.]+)/.exec(ffmpegOutput);
  const size = /Video:.*?[\s,](\d{2,5})x(\d{2,5})[\s,[]/.exec(ffmpegOutput);
  if (!dur || !size) return undefined;
  return { durationSec: Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]), width: Number(size[1]), height: Number(size[2]) };
}

function probeClip(file: string): Promise<ClipInfo> {
  return new Promise((done, fail) => {
    // ffmpeg without an output file exits with an error, but prints the file's details first: that is what is read
    execFile(ffmpeg(), ['-hide_banner', '-i', file], { maxBuffer: 1 << 20, env: ffmpegEnv() }, (_err, _out, stderr) => {
      const info = parseClipInfo(stderr);
      info ? done(info) : fail(new Error(`Could not read the clip: ${file}`));
    });
  });
}

const EXTENSIONS = new Set(['.mp4', '.mov', '.webm']);

/** Reads each file, and copies it (once) into <publicDir>/clips so the template can play it. */
export async function prepareClips(files: readonly string[], publicDir: string, o: { aiGenerated?: boolean } = {}): Promise<Clip[]> {
  const clips: Clip[] = [];
  for (const f of files) {
    const file = resolve(f);
    if (!EXTENSIONS.has(extname(file).toLowerCase())) throw new Error(`Clip "${f}" must be an .mp4, .mov or .webm file`);
    if (!existsSync(file)) throw new Error(`Clip not found: ${f}`);
    const info = await probeClip(file);
    const st = statSync(file);
    const name = `${createHash('sha256').update(`${file}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 16)}${extname(file).toLowerCase()}`;
    const target = join(publicDir, 'clips', name);
    if (!existsSync(target)) {
      mkdirSync(join(publicDir, 'clips'), { recursive: true });
      copyFileSync(file, target);
    }
    clips.push({ src: `clips/${name}`, durationSec: info.durationSec, ...(info.width > info.height ? { wide: true } : {}), ...(o.aiGenerated ? { aiGenerated: true } : {}) });
  }
  return clips;
}

/** The script of a montage; throws with every problem found in the clips or texts. */
export async function buildMontageScript(spec: MontageSpec, publicDir: string): Promise<Script> {
  const draft = MontageDraft.parse({
    title: spec.title ?? spec.hook,
    hookType: 'cliffhanger',
    hook: spec.hook,
    texts: spec.texts ?? [],
    closing: spec.closing,
    caption: spec.caption ?? '',
    hashtags: spec.hashtags ?? [],
  });
  const clips = await prepareClips(spec.clips, publicDir, { aiGenerated: spec.aiGenerated });
  const issues = montageIssues(clips);
  if (issues.length) throw new Error(`The montage cannot be made: ${issues.join('; ')}`);
  return montageToScript(draft, clips);
}
