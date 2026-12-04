import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

/** Proje kökü ve yerel araçların yeri. İndirilen her şey .cache/ altında (git'e girmez). */
export const ROOT = resolve(import.meta.dirname, '../../..');
export const CACHE = join(ROOT, '.cache');

export const PIPER_EXE = join(CACHE, 'piper', 'piper', 'piper.exe');
export const VOICES_DIR = join(CACHE, 'voices');

export const WHISPER_DIR = join(CACHE, 'whisper');
export const WHISPER_VERSION = '1.5.5';
/** "base" Türkçe kelime zamanları için yeterli (metni zaten biliyoruz, yalnızca zaman lazım). */
export const WHISPER_MODEL = 'base' as const;

/** Seslerin yazıldığı yer: Remotion staticFile() ile okuyabilsin diye video paketinin public klasörü. */
export const VIDEO_PUBLIC = join(ROOT, 'packages', 'video', 'public');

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
  const dir = dirname(require.resolve(`${pkg}/package.json`, { paths: [ROOT] }));
  return (ffmpegPath = join(dir, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'));
}
