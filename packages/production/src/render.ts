import { join } from 'node:path';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { formatDefinition } from '@ro/pipeline';
import type { Script } from '@ro/pipeline/script';
import { ROOT } from '@ro/tts';

const VIDEO_DIR = join(ROOT, 'packages', 'video');
let bundled: Promise<string> | undefined;
/** The library points this at a pre-built bundle so templates are never compiled on the user's machine. */
let prebuilt: string | undefined;
export function usePrebuiltBundle(dir: string | undefined): void {
  prebuilt = dir;
}

/** Webpack paketi süreç başına bir kez hazırlanır (her render'da yeniden paketlemek dakikalar alır). */
function serveUrl(): Promise<string> {
  if (prebuilt) return Promise.resolve(prebuilt);
  bundled ??= bundle({
    entryPoint: join(VIDEO_DIR, 'src', 'index.ts'),
    rootDir: VIDEO_DIR,
    publicDir: join(VIDEO_DIR, 'public'),
  });
  return bundled;
}

/**
 * Kare kalitesi ve renk: Remotion varsayılanı JPEG kalite 80 (yazı kenarlarında bozulma) ve BT.601 renk uzayı.
 * Instagram/telefonlar HD'yi BT.709 bekler. crf 22 (varsayılan 18) dosyayı küçük tutar.
 */
const QUALITY = { jpegQuality: 95, colorSpace: 'bt709', crf: 22 } as const;

export async function renderScript(script: Script, outMp4: string, coverPng?: string, onProgress?: (p: number) => void): Promise<void> {
  const id = formatDefinition(script.formatId).composition;
  // The bundle holds a copy of public/: voice files made after bundling need a new one
  if (!prebuilt && script.scenes.some((s) => s.audio)) bundled = undefined;
  const url = await serveUrl();
  const inputProps = script as unknown as Record<string, unknown>;
  // Tek tarayıcı: şema doğrulama, video ve kapak aynı Chrome'u kullanır
  const browser = await openBrowser('chrome');
  try {
    // calculateMetadata şemayı doğrular: kurallara uymayan senaryo burada durur
    const composition = await selectComposition({ serveUrl: url, id, inputProps, puppeteerInstance: browser });
    await renderMedia({ serveUrl: url, composition, inputProps, codec: 'h264', outputLocation: outMp4, puppeteerInstance: browser, ...QUALITY, onProgress: ({ progress }) => onProgress?.(progress) });
    if (coverPng) await renderStill({ serveUrl: url, composition, inputProps, frame: 0, output: coverPng, puppeteerInstance: browser });
  } finally {
    await browser.close({ silent: true });
  }
}
