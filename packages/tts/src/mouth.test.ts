import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mouthCurve } from './mouth.js';

const RATE = 16000;
/** Alternates loud tone and silence: [0.5 s loud, 0.5 s quiet] x 3. */
function bursts(): { rate: number; samples: Int16Array } {
  const out: number[] = [];
  for (let k = 0; k < 6; k++) for (let n = 0; n < RATE / 2; n++) out.push(k % 2 === 0 ? Math.round(9000 * Math.sin(n / 5) * (0.6 + 0.4 * Math.sin(n / 400))) : Math.round((Math.random() - 0.5) * 0)); // exact silence between
  return { rate: RATE, samples: Int16Array.from(out) };
}

test('one value per frame, between 0 and 1, the same every time', () => {
  const a = mouthCurve(bursts(), { fps: 30 });
  assert.equal(a.length, Math.ceil((6 * RATE) / 2 / (RATE / 30)));
  assert.ok(a.every((v) => v >= 0 && v <= 1));
  assert.deepEqual(mouthCurve(bursts(), { fps: 30 }), a);
});

test('the mouth is open while speaking and closes between bursts', () => {
  const c = mouthCurve(bursts(), { fps: 30, leadMs: 0 });
  const avg = (from: number, to: number) => c.slice(Math.round(from * 30), Math.round(to * 30)).reduce((x, y) => x + y, 0) / ((to - from) * 30);
  assert.ok(avg(0.1, 0.45) > 0.6, `speaking ${avg(0.1, 0.45)}`);
  assert.ok(avg(0.8, 1.0) < 0.1, `silent ${avg(0.8, 1.0)}`);
  assert.ok(avg(1.1, 1.45) > 0.6);
  assert.equal(Math.max(...c), 1);
});

test('lead moves the curve earlier; pure silence stays closed', () => {
  const plain = mouthCurve(bursts(), { fps: 30, leadMs: 0 });
  const led = mouthCurve(bursts(), { fps: 30, leadMs: 100 });
  const firstOpen = (c: number[]) => c.findIndex((v, i) => i > 20 && v > 0.5);
  assert.ok(firstOpen(led) < firstOpen(plain));
  const quiet = mouthCurve({ rate: RATE, samples: new Int16Array(RATE) }, { fps: 30 });
  assert.ok(quiet.every((v) => v === 0));
  assert.throws(() => mouthCurve({ rate: RATE, samples: new Int16Array(0) }), /no samples/);
  assert.throws(() => mouthCurve(bursts(), { fps: 0 }), /fps/);
});
