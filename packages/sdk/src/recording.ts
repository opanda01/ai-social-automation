import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OwnVoiceProvider, recordingName, toSpoken, type Pronunciations } from '@ro/tts';

export interface RecordingLine {
  /** The WAV file name to record, inside `dir`. Changes when the text changes. */
  file: string;
  /** Exactly what to read aloud (numbers and pronunciations already spelled out). */
  text: string;
  /** Already recorded. */
  done: boolean;
}

export interface RecordingPlan {
  dir: string;
  lines: RecordingLine[];
}

/**
 * Which lines of a script you still have to record for your own voice, and under what file names.
 * Writes `to-record.txt` (name, tab, text) into the recordings folder when something is missing.
 * Call `useHome()` first so the folder is under your work folder.
 */
export function recordingPlan(script: { lang?: 'tr' | 'en'; scenes: { voiceover: string }[] }, opts: { voiceId?: string; pronunciations?: Pronunciations } = {}): RecordingPlan {
  const provider = new OwnVoiceProvider(opts.voiceId ?? 'default');
  const lang = script.lang ?? 'tr';
  const seen = new Set<string>();
  const lines: RecordingLine[] = [];
  for (const sc of script.scenes) {
    const text = toSpoken(sc.voiceover, lang, opts.pronunciations);
    if (!text.trim() || seen.has(text)) continue; // a silent scene needs no recording; a repeated line is recorded once
    seen.add(text);
    const file = recordingName(text);
    lines.push({ file, text, done: existsSync(join(provider.dir, file)) });
  }
  const missing = lines.filter((l) => !l.done);
  if (missing.length) {
    mkdirSync(provider.dir, { recursive: true });
    writeFileSync(join(provider.dir, 'to-record.txt'), missing.map((l) => `${l.file}\t${l.text}`).join('\n') + '\n');
  }
  return { dir: provider.dir, lines };
}
