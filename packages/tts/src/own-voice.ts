import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './paths.js';
import type { TtsProvider } from './providers.js';

/** File name of the recording for a line: changes when the text changes, so stale audio is never reused. */
export const recordingName = (text: string) => `${createHash('sha256').update(text).digest('hex').slice(0, 12)}.wav`;

/**
 * Your own voice: free and commercially usable. Reads PCM WAV files from recordings/<voiceId>/.
 * When files are missing, the lines to record are written to to-record.txt in the same folder.
 * Speed changes are not applied to recordings; a hook that is too long is reported as an issue.
 */
export class OwnVoiceProvider implements TtsProvider {
  readonly id = 'own-voice';
  readonly license = 'Own recording';
  readonly publishable = true;
  readonly dir: string;

  constructor(readonly voiceId = 'default', baseDir = join(ROOT, 'recordings')) {
    if (!/^[A-Za-z0-9_-]+$/.test(voiceId)) throw new Error(`Invalid voice id "${voiceId}" (letters, digits, - and _ only)`);
    this.dir = join(baseDir, voiceId);
  }

  async prepare(texts: readonly string[]): Promise<void> {
    const missing = texts.filter((t) => !existsSync(join(this.dir, recordingName(t))));
    if (!missing.length) return;
    mkdirSync(this.dir, { recursive: true });
    const list = join(this.dir, 'to-record.txt');
    writeFileSync(list, missing.map((t) => `${recordingName(t)}\t${t}`).join('\n') + '\n');
    throw new Error(`${missing.length} recording(s) missing. Record each line as a WAV file with the given name; see ${list}`);
  }

  async synthesize(text: string, outWav: string): Promise<void> {
    await this.prepare([text]);
    copyFileSync(join(this.dir, recordingName(text)), outWav);
  }
}
