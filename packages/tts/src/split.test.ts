import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pcmToWav } from './gemini-wav.js';
import { cutPoints, readPcm, splitTake } from './split.js';

const RATE = 8000;
/** Loud tone for the given seconds, silence in between: [loud, quiet, loud, quiet, loud]. */
function take(parts: number[]): Int16Array {
  const out: number[] = [];
  parts.forEach((sec, i) => {
    for (let n = 0; n < sec * RATE; n++) out.push(i % 2 === 0 ? Math.round(8000 * Math.sin(n / 3)) : 0);
  });
  return Int16Array.from(out);
}
const wavOf = (s: Int16Array) => pcmToWav(Buffer.from(s.buffer, s.byteOffset, s.byteLength), RATE);

test('readPcm reads rate and samples, even with an extra chunk before data', () => {
  const s = take([0.2]);
  const plain = wavOf(s);
  const extra = Buffer.concat([plain.subarray(0, 36), Buffer.from('LIST'), Buffer.from([4, 0, 0, 0]), Buffer.from('abcd'), plain.subarray(36)]);
  for (const b of [plain, extra]) {
    const p = readPcm(b);
    assert.equal(p.rate, RATE);
    assert.equal(p.samples.length, s.length);
    assert.equal(p.samples[100], s[100]);
  }
  assert.throws(() => readPcm(Buffer.from('nope')), /Not a WAV/);
});

test('cutPoints cuts in the silence between two lines, not through the words', () => {
  // line 1: 0-1 s, silence 1-1.6 s, line 2: 1.6-2.6 s
  const pcm = readPcm(wavOf(take([1, 0.6, 1])));
  const cuts = cutPoints(pcm, [{ first: 0, last: 1 }, { first: 1.6, last: 2.6 }]);
  assert.equal(cuts.length, 3);
  assert.equal(cuts[0], 0);
  assert.equal(cuts[2], pcm.samples.length);
  assert.ok(cuts[1]! > 1.0 * RATE && cuts[1]! < 1.6 * RATE, `cut at ${cuts[1]! / RATE} s`);
});

test('splitTake writes one WAV per line using the recogniser it is given', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-split-'));
  try {
    const src = join(dir, 'take.wav');
    const { writeFileSync } = await import('node:fs');
    writeFileSync(src, wavOf(take([1, 0.6, 1])));
    const outs = [join(dir, 'a.wav'), join(dir, 'b.wav')];
    const hear = async () => [
      { word: 'hello', start: 0.05, end: 0.5 },
      { word: 'there', start: 0.55, end: 1.0 },
      { word: 'good', start: 1.6, end: 2.0 },
      { word: 'bye', start: 2.1, end: 2.6 },
    ];
    await splitTake(src, ['hello there', 'good bye'], outs, { lang: 'en', workDir: dir, hear });
    const [a, b] = outs.map((o) => readPcm(readFileSync(o)));
    assert.equal(a!.rate, RATE);
    assert.ok(a!.samples.length > 1.0 * RATE && b!.samples.length > 1.0 * RATE);
    assert.equal(a!.samples.length + b!.samples.length, readPcm(readFileSync(src)).samples.length);
    await assert.rejects(splitTake(src, ['x'], outs, { lang: 'en', workDir: dir, hear }), /one output per line/);
    await assert.rejects(splitTake(src, [' ', 'x'], outs, { lang: 'en', workDir: dir, hear }), /no words/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
