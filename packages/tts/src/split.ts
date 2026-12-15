import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { alignWords, whisperWords, type Timed } from './align.js';
import { toWhisperWav } from './audio.js';
import { pcmToWav } from './gemini-wav.js';

/** Mono 16-bit PCM read from a WAV file. */
export interface Pcm {
  rate: number;
  samples: Int16Array;
}

/** Reads a mono 16-bit PCM WAV (finds the "data" chunk, so extra chunks are fine). */
export function readPcm(wav: Buffer): Pcm {
  if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Not a WAV file.');
  let off = 12;
  let rate = 0;
  while (off + 8 <= wav.length) {
    const id = wav.toString('ascii', off, off + 4);
    const size = wav.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      if (wav.readUInt16LE(off + 8 + 2) !== 1 || wav.readUInt16LE(off + 8 + 14) !== 16) throw new Error('Only mono 16-bit PCM WAV can be split.');
      rate = wav.readUInt32LE(off + 8 + 4);
    } else if (id === 'data') {
      const start = off + 8;
      const end = Math.min(wav.length, start + size);
      const n = Math.floor((end - start) / 2);
      const samples = new Int16Array(n);
      for (let i = 0; i < n; i++) samples[i] = wav.readInt16LE(start + i * 2);
      if (!rate) throw new Error('WAV has no fmt chunk before data.');
      return { rate, samples };
    }
    off += 8 + size + (size % 2);
  }
  throw new Error('WAV data section not found.');
}

/**
 * Where to cut one recording into lines: between the last word of a line and the first of the next, at the quietest
 * moment (a 20 ms window slid in 5 ms steps). `lines[i]` has the start and end second of its first and last word.
 * Returns lines.length + 1 sample positions: 0, the cuts, the end.
 */
export function cutPoints(pcm: Pcm, lines: { first: number; last: number }[]): number[] {
  const win = Math.round(pcm.rate * 0.02);
  const step = Math.max(1, Math.round(pcm.rate * 0.005));
  const clamp = (s: number) => Math.max(0, Math.min(pcm.samples.length, Math.round(s * pcm.rate)));
  const energy = (at: number) => {
    let t = 0;
    for (let i = at; i < at + win && i < pcm.samples.length; i++) t += pcm.samples[i]! ** 2;
    return t;
  };
  const cuts = [0];
  for (let i = 1; i < lines.length; i++) {
    const a = clamp(lines[i - 1]!.last - 0.1);
    const b = Math.max(a + win, clamp(lines[i]!.first + 0.1));
    let best = a;
    let bestE = energy(a);
    for (let at = a + step; at <= b; at += step) {
      const e = energy(at);
      if (e < bestE) [best, bestE] = [at, e];
    }
    cuts.push(Math.min(pcm.samples.length, best + Math.floor(win / 2)));
  }
  cuts.push(pcm.samples.length);
  return cuts;
}

/** Cuts a recording of several lines into one WAV per line (same sample rate, mono 16-bit). */
export async function splitTake(takeWav: string, texts: string[], outs: string[], o: { lang: 'tr' | 'en'; workDir: string; /** Finds word times in the recording. Default: whisper.cpp. For tests and other recognisers. */ hear?: (wav: string, lang: 'tr' | 'en') => Promise<Timed[]> }): Promise<void> {
  if (texts.length !== outs.length) throw new Error('splitTake: one output per line.');
  const pcm = readPcm(readFileSync(takeWav));
  const words = texts.map((t) => t.split(/\s+/).filter(Boolean));
  if (words.some((w) => !w.length)) throw new Error('A line to split has no words.');
  const hear =
    o.hear ??
    (async (wav: string, lang: 'tr' | 'en') => {
      const small = join(o.workDir, 'split-whisper.wav');
      await toWhisperWav(wav, small);
      return whisperWords(small, lang);
    });
  const aligned: Timed[] = alignWords(words.flat(), await hear(takeWav, o.lang), pcm.samples.length / pcm.rate);
  let k = 0;
  const lines = words.map((w) => {
    const part = aligned.slice(k, (k += w.length));
    return { first: part[0]!.start, last: part.at(-1)!.end };
  });
  const cuts = cutPoints(pcm, lines);
  outs.forEach((out, i) => {
    const slice = pcm.samples.subarray(cuts[i]!, cuts[i + 1]!);
    writeFileSync(out, pcmToWav(Buffer.from(slice.buffer, slice.byteOffset, slice.byteLength), pcm.rate));
  });
}
