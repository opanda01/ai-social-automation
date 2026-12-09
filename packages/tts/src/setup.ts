import { mkdirSync } from 'node:fs';
import { downloadWhisperModel, installWhisperCpp } from '@remotion/install-whisper-cpp';
import { CACHE, WHISPER_DIR, WHISPER_MODEL, WHISPER_VERSION } from './paths.js';

let ready: Promise<void> | undefined;

/**
 * Installs whisper.cpp and its model under CACHE (one time, free; the model is ~140 MB).
 * Word timing for voiced videos needs it. Safe to call again: it does nothing when installed.
 */
export function installWhisper(log: (m: string) => void = () => {}): Promise<void> {
  ready ??= (async () => {
    mkdirSync(CACHE, { recursive: true });
    // The installer drops its zip in the current folder, so run it from CACHE and then go back.
    const back = process.cwd();
    process.chdir(CACHE);
    try {
      const w = await installWhisperCpp({ to: WHISPER_DIR, version: WHISPER_VERSION, printOutput: false });
      log(`whisper.cpp ${WHISPER_VERSION}: ${w.alreadyExisted ? 'already installed' : 'installed'}`);
      let last = -1;
      const m = await downloadWhisperModel({
        model: WHISPER_MODEL,
        folder: WHISPER_DIR,
        printOutput: false,
        onProgress: (done, total) => {
          const pct = Math.floor((done / total) * 10) * 10;
          if (pct !== last) log(`downloading whisper model ${(last = pct)}%`);
        },
      });
      log(`whisper model "${WHISPER_MODEL}": ${m.alreadyExisted ? 'present' : 'downloaded'}`);
    } finally {
      process.chdir(back);
    }
  })().catch((e) => {
    ready = undefined; // allow a retry
    throw e;
  });
  return ready;
}
