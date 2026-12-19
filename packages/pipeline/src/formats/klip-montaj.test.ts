import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { CROSSFADE_SEC, HOOK_SEC, MontageDraft, MontageScript, montageIssues, montageToScript, type Clip } from './klip-montaj.js';

const SAMPLE = resolve(import.meta.dirname, '../../../video/samples/klip-montaj-01.json');
const draft = () => MontageDraft.parse(JSON.parse(readFileSync(SAMPLE, 'utf8')).draft);
const clips = (n: number, sec = 8): Clip[] => Array.from({ length: n }, (_, i) => ({ src: `clips/${i + 1}.mp4`, durationSec: sec }));

test('three clips become a valid script: hook on the first clip, texts in order, closing on the last', () => {
  const s = montageToScript(draft(), clips(3));
  assert.deepEqual(s.scenes.map((x) => x.component), ['clip-hook', 'clip', 'clip', 'clip-closing']);
  assert.equal(s.scenes[0]!.durationSec, HOOK_SEC);
  assert.equal(s.scenes[0]!.props.src, s.scenes[1]!.props.src); // hook and the rest of clip 1 are one clip
  assert.deepEqual(s.scenes.map((x) => x.onScreenText), ['One day, on this terrace.', 'From the same table,', 'to the same view.', 'Who would you bring?']);
  assert.doesNotThrow(() => MontageScript.parse(s));
  // crossfade: the clips overlap by CROSSFADE_SEC, so the total is shorter than the sum of the clips
  const total = s.scenes.reduce((t, x) => t + x.durationSec, 0);
  assert.ok(Math.abs(total - (3 * 8 - 2 * CROSSFADE_SEC)) < 0.05, String(total));
});

test('four clips use at most 8 s of each; long clips are cut, short ones kept', () => {
  const four = montageToScript(draft(), clips(4, 12));
  assert.ok(four.scenes.reduce((t, x) => t + x.durationSec, 0) <= 32);
  const mixed = montageToScript(draft(), [{ src: 'a.mp4', durationSec: 4 }, ...clips(2, 6)]);
  assert.equal(mixed.scenes[1]!.durationSec, 4 - CROSSFADE_SEC - HOOK_SEC);
});

test('wide and AI-made flags travel with the clip; the number of clips is checked', () => {
  const s = montageToScript(draft(), [{ ...clips(1)[0]!, wide: true, aiGenerated: true }, ...clips(2).map((c, i) => ({ ...c, src: `b${i}.mp4` }))]);
  assert.equal(s.scenes[0]!.props.wide, true);
  assert.equal(s.scenes[0]!.aiGenerated, true);
  assert.equal(s.scenes.at(-1)!.aiGenerated, false);
  assert.throws(() => montageToScript(draft(), clips(2)), /3-4 clips/);
  assert.throws(() => montageToScript(draft(), clips(5)), /3-4 clips/);
});

test('clip problems are reported before rendering; a long hook is rejected', () => {
  assert.deepEqual(montageIssues(clips(3)), []);
  assert.match(montageIssues(clips(2)).join(), /needs 3-4/);
  assert.match(montageIssues([{ src: 'a', durationSec: 2 }, ...clips(2)]).join(), /Clip 1 is 2\.0 s/);
  assert.match(montageIssues([{ src: 'a', durationSec: 3.2 }, ...clips(2)]).join(), /shorter than 3\.5 s/);
  assert.throws(() => MontageDraft.parse({ ...draft(), hook: 'One day on this very quiet terrace' }), /at most 6 words/);
});
