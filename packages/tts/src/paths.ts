import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

/**
 * Project root and where local tools live. Everything downloaded goes under .cache/ (not in git).
 * In the repo these come from the folder layout; the library calls configurePaths() to point them at the user's folder.
 * They are live bindings: importers see the new values after configurePaths().
 */
export let ROOT = resolve(import.meta.dirname, '../../..');
export let CACHE = join(ROOT, '.cache');

export let PIPER_EXE = join(CACHE, 'piper', 'piper', 'piper.exe');
export let VOICES_DIR = join(CACHE, 'voices');

export let WHISPER_DIR = join(CACHE, 'whisper');
export const WHISPER_VERSION = '1.5.5';
/** "base" Türkçe kelime zamanları için yeterli (metni zaten biliyoruz, yalnızca zaman lazım). */
export const WHISPER_MODEL = 'base' as const;

/** Seslerin yazıldığı yer: Remotion staticFile() ile okuyabilsin diye video paketinin public klasörü. */
export let VIDEO_PUBLIC = join(ROOT, 'packages', 'video', 'public');

export interface PathConfig {
  /** Base for "recordings/" and relative output. */
  root: string;
  /** Downloaded tools (piper, whisper, voices). */
  cache: string;
  /** The public/ folder of the Remotion bundle that will be rendered. */
  videoPublic: string;
}

/** Points all paths at another layout (the library does this once, before voicing). */
export function configurePaths(c: PathConfig): void {
  ROOT = c.root;
  CACHE = c.cache;
  PIPER_EXE = join(CACHE, 'piper', 'piper', 'piper.exe');
  VOICES_DIR = join(CACHE, 'voices');
  WHISPER_DIR = join(CACHE, 'whisper');
  VIDEO_PUBLIC = c.videoPublic;
}

/**
 * Remotion'ın kendi ffmpeg'i (ayrı kurulum gerekmez). İlk kullanımda aranır:
 * böylece ffmpeg gerektirmeyen modüller (ör. hizalama testleri) Linux CI'da da yüklenebilir.
 */
let ffmpegPath: string | undefined;
export function ffmpeg(): string {
  if (ffmpegPath) return ffmpegPath;
  const pkg =
    process.platform === 'win32'
      ? '@remotion/compositor-win32-x64-msvc'
      : process.platform === 'darwin'
        ? `@remotion/compositor-darwin-${process.arch}`
        : `@remotion/compositor-linux-${process.arch === 'arm64' ? 'arm64' : 'x64'}-gnu`;
  const require = createRequire(import.meta.url);
  const dir = dirname(require.resolve(`${pkg}/package.json`, { paths: [ROOT, import.meta.dirname] }));
  return (ffmpegPath = join(dir, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'));
}

/**
 * Environment for running Remotion's ffmpeg ourselves. On macOS and Linux its shared libraries (libavdevice…)
 * sit next to the binary and are only found when the library path points there; Remotion sets this when it
 * runs the binary, and we must do the same.
 */
export function ffmpegEnv(): NodeJS.ProcessEnv {
  if (process.platform === 'win32') return process.env;
  const key = process.platform === 'darwin' ? 'DYLD_LIBRARY_PATH' : 'LD_LIBRARY_PATH';
  const dir = dirname(ffmpeg());
  const old = process.env[key];
  return { ...process.env, [key]: old ? `${dir}:${old}` : dir };
}
