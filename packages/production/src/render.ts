import { join } from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import type { Script } from '@ro/pipeline/script';
import { ROOT } from '@ro/tts';

/** Format → Remotion kompozisyonu (packages/video/src/Root.tsx). */
export const COMPOSITIONS: Record<string, string> = {
  'hikaye-anlatimi': 'PsyStory',
  'geri-sayim': 'GeriSayimSesli',
  'kim-yalan-soyluyor': 'KimYalanSesli',
  mesajlasma: 'Mesajlasma',
  'mit-mi-gercek-mi': 'PsyMyth',
};

const VIDEO_DIR = join(ROOT, 'packages', 'video');
let bundled: Promise<string> | undefined;

/** Webpack paketi süreç başına bir kez hazırlanır (her render'da yeniden paketlemek dakikalar alır). */
function serveUrl(): Promise<string> {
  bundled ??= bundle({
    entryPoint: join(VIDEO_DIR, 'src', 'index.ts'),
    rootDir: VIDEO_DIR,
    publicDir: join(VIDEO_DIR, 'public'),
  });
  return bundled;
}

export async function renderScript(script: Script, outMp4: string, coverPng?: string, onProgress?: (p: number) => void): Promise<void> {
  const id = COMPOSITIONS[script.formatId];
  if (!id) throw new Error(`"${script.formatId}" formatı için şablon yok`);
  const url = await serveUrl();
  const inputProps = script as unknown as Record<string, unknown>;
  // calculateMetadata şemayı doğrular: kurallara uymayan senaryo burada durur
  const composition = await selectComposition({ serveUrl: url, id, inputProps });
  await renderMedia({ serveUrl: url, composition, inputProps, codec: 'h264', outputLocation: outMp4, onProgress: ({ progress }) => onProgress?.(progress) });
  if (coverPng) await renderStill({ serveUrl: url, composition, inputProps, frame: 0, output: coverPng });
}
