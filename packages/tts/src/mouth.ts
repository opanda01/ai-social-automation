import { readFileSync } from 'node:fs';
import { readPcm, type Pcm } from './split.js';

export interface MouthOptions {
  /** Curve values per second of video. Default 30. */
  fps?: number;
  /** How slowly the mouth closes, in ms (it opens three times faster). Default 60. */
  smoothMs?: number;
  /** Frames quieter than the noise floor plus this many dB count as silence. Default 8. */
  gateDb?: number;
  /** Shift the curve this much earlier: a mouth that moves a hair before the sound looks in sync. Default 40 ms. */
  leadMs?: number;
}

/** numpy-style percentile (linear between neighbours); p in 0..100. */
function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const at = ((s.length - 1) * p) / 100;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return s[lo]! + (s[hi]! - s[lo]!) * (at - lo);
}

/**
 * How open a cartoon mouth should be, per video frame (0 closed to 1 wide open), from a spoken WAV (mono 16-bit).
 * Pure code: no Python, no API, same input and options always give the same curve.
 *
 * Loudness per frame (a Hann window two frames wide, in dB); frames below the noise floor + `gateDb` are silent; the quiet end
 * of the speech maps to 0 and the loud end to 1, so the mouth opens on syllables and nearly closes between them; opening is
 * fast and closing slow, so it does not chatter. It follows loudness only: it opens and closes, it does not shape vowels.
 * The approach follows the MIT-licensed `mouth_curve` of motionforge (see THIRD_PARTY_NOTICES.md); this is a fresh implementation.
 */
export function mouthCurve(audio: string | Pcm, o: MouthOptions = {}): number[] {
  const fps = o.fps ?? 30;
  if (!(fps > 0 && fps <= 240)) throw new Error('mouthCurve: fps must be more than 0 and at most 240.');
  const smoothMs = o.smoothMs ?? 60;
  const gateDb = o.gateDb ?? 8;
  const leadMs = o.leadMs ?? 40;
  const pcm = typeof audio === 'string' ? readPcm(readFileSync(audio)) : audio;
  const n = pcm.samples.length;
  if (!n) throw new Error('mouthCurve: the audio has no samples.');

  // Loudness (dB) per frame
  const hop = pcm.rate / fps;
  const frames = Math.ceil(n / hop);
  const win = Math.max(2, Math.round(2 * hop));
  const hann = Array.from({ length: win }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win));
  const db = new Array<number>(frames);
  for (let f = 0; f < frames; f++) {
    const start = Math.round(f * hop) - Math.floor(win / 2); // window centred on the frame time
    let sum = 0;
    for (let i = 0; i < win; i++) {
      const at = start + i;
      const v = at >= 0 && at < n ? (pcm.samples[at]! / 32768) * hann[i]! : 0;
      sum += v * v;
    }
    db[f] = 20 * Math.log10(Math.sqrt(sum / win + 1e-12) + 1e-9);
  }

  // Gate and scale
  const floor = percentile(db, 10);
  const gate = Math.max(floor + gateDb, -60);
  const voiced = db.filter((d) => d > gate);
  const top = voiced.length ? percentile(voiced, 95) : gate + 20;
  const low = voiced.length ? Math.max(gate, percentile(voiced, 20) - 2) : gate;
  const span = Math.max(top - low, 6);
  const target = db.map((d) => Math.min(1, Math.max(0, (d - low) / span)) ** 1.2);

  // Fast attack, slow release
  const release = Math.max(smoothMs, 1) / 1000;
  const attack = release / 3;
  const aUp = 1 - Math.exp(-1 / (attack * fps));
  const aDown = 1 - Math.exp(-1 / (release * fps));
  let cur = 0;
  let curve = target.map((v) => {
    cur += (v - cur) * (v > cur ? aUp : aDown);
    return cur;
  });

  const lead = Math.round((leadMs / 1000) * fps);
  if (lead > 0) curve = [...curve.slice(lead), ...new Array<number>(Math.min(lead, curve.length)).fill(0)];
  const peak = Math.max(0, ...curve);
  return curve.map((v) => Math.round((peak > 0 ? v / peak : 0) * 1000) / 1000);
}
