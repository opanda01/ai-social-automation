import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { bestOfN } from './best-of.js';
import type { TtsProvider } from './providers.js';

/** A WAV of `sec` seconds (16 kHz, mono, 16-bit) whose first data byte is `tag`, so a test can tell takes apart. */
function wav(sec: number, tag: number): Buffer {
  const n = Math.round(16000 * sec) * 2;
  const b = Buffer.alloc(44 + n);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24);
  b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n, 40);
  b[44] = tag;
  return b;
}

/** Take i has the given duration; `tag` is the take number + 1. */
function provider(secs: number[]): TtsProvider & { calls_made: number } {
  const p = {
    calls_made: 0,
    id: 'fake',
    voiceId: 'v',
    license: 'l',
    publishable: true,
    estimateUsd: (c: number) => c / 1000,
    synthesize: async (_t: string, out: string) => {
      const i = p.calls_made++;
      writeFileSync(out, wav(secs[i]!, i + 1));
    },
  };
  return p as unknown as TtsProvider & { calls_made: number };
}

const tag = (file: string) => readFileSync(file)[44];

function withTmp<T>(f: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), 'sib-bo-'));
  return f(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test('keeps the take with the best score', () =>
  withTmp(async (dir) => {
    const inner = provider([1, 1, 1]);
    const scores = [2, 5, 3];
    let k = 0;
    const p = bestOfN(inner, { n: 3, judge: async () => scores[k++]! });
    await p.synthesize('hi', join(dir, 'out.wav'));
    assert.equal(inner.calls_made, 3);
    assert.equal(tag(join(dir, 'out.wav')), 2); // the second take scored 5
  }));

test('a tie goes to the take closest to the median length', () =>
  withTmp(async (dir) => {
    const inner = provider([0.5, 2.0, 2.1]); // median is 2.0: the cut-off take (0.5) loses the tie
    const p = bestOfN(inner, { n: 3, judge: async () => 4 });
    await p.synthesize('hi', join(dir, 'out.wav'));
    assert.equal(tag(join(dir, 'out.wav')), 2);
  }));

test('the budget is told every take is a paid call, and prices still work', () => {
  const p = bestOfN(provider([1, 1, 1, 1]), { n: 3, judge: async () => 1 });
  assert.equal(p.calls, 3);
  assert.equal(p.estimateUsd?.(2000), 2);
  assert.equal(bestOfN({ ...provider([1]), calls: 2 }, { n: 3, judge: async () => 1 }).calls, 6);
});

test('n = 1 passes straight through; a bad n is refused', () =>
  withTmp(async (dir) => {
    const inner = provider([1]);
    const p = bestOfN(inner, { n: 1, judge: async () => assert.fail('no judging needed') });
    await p.synthesize('hi', join(dir, 'out.wav'));
    assert.equal(inner.calls_made, 1);
    assert.throws(() => bestOfN(inner, { n: 0 }), /n must be/);
  }));
