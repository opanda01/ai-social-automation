// Yerel ses araçlarını kurar (tek seferlik, ücretsiz): whisper.cpp + model.
// Piper ve Türkçe ses .cache/ altına elle indirildi (bkz. README "Seslendirme").
//   npm run tts:kurulum
import { existsSync } from 'node:fs';
import { PIPER_EXE, VOICES_DIR } from '../paths.js';
import { installWhisper } from '../setup.js';

await installWhisper((m) => console.log(m));

console.log(`piper: ${existsSync(PIPER_EXE) ? 'found' : 'MISSING'} · Turkish voice: ${existsSync(`${VOICES_DIR}/tr_TR-dfki-medium.onnx`) ? 'found' : 'MISSING'}`);
