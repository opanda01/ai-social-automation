// Yerel ses araçlarını kurar (tek seferlik, ücretsiz): whisper.cpp + model.
// Piper ve Türkçe ses .cache/ altına elle indirildi (bkz. README "Seslendirme").
//   npm run tts:kurulum
import { existsSync, mkdirSync } from 'node:fs';
import { downloadWhisperModel, installWhisperCpp } from '@remotion/install-whisper-cpp';
import { CACHE, PIPER_EXE, VOICES_DIR, WHISPER_DIR, WHISPER_MODEL, WHISPER_VERSION } from '../paths.js';

mkdirSync(CACHE, { recursive: true });
process.chdir(CACHE); // indirilen zip geçici olarak buraya düşer

const w = await installWhisperCpp({ to: WHISPER_DIR, version: WHISPER_VERSION, printOutput: false });
console.log(`whisper.cpp ${WHISPER_VERSION}: ${w.alreadyExisted ? 'zaten kurulu' : 'kuruldu'}`);

let last = -1;
const m = await downloadWhisperModel({
  model: WHISPER_MODEL,
  folder: WHISPER_DIR,
  printOutput: false,
  onProgress: (done, total) => {
    const pct = Math.floor((done / total) * 10) * 10;
    if (pct !== last) process.stdout.write(`  model indiriliyor %${(last = pct)}\r`);
  },
});
console.log(`whisper modeli "${WHISPER_MODEL}": ${m.alreadyExisted ? 'zaten var' : 'indirildi'}          `);

console.log(`piper: ${existsSync(PIPER_EXE) ? 'var' : 'YOK'} · Türkçe ses: ${existsSync(`${VOICES_DIR}/tr_TR-dfki-medium.onnx`) ? 'var' : 'YOK'}`);
