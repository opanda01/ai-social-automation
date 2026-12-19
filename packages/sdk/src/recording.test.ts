import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { configurePaths, recordingName, ROOT, CACHE, VIDEO_PUBLIC } from '@ro/tts';
import { recordingPlan } from './recording.js';

const saved = { root: ROOT, cache: CACHE, videoPublic: VIDEO_PUBLIC };
/** Points the library at a fresh temporary work folder (never the real project folder). */
const fresh = () => {
  const home = mkdtempSync(join(tmpdir(), 'sib-rec-'));
  configurePaths({ ...saved, root: home });
  return home;
};
test.after(() => configurePaths(saved));

const script = { lang: 'en' as const, scenes: [{ voiceover: 'Hello there.' }, { voiceover: '' }, { voiceover: 'Hello there.' }, { voiceover: 'See you at 5.' }] };

test('recording plan: lists each distinct spoken line once, skips silent scenes, writes the to-record list', () => {
  const home = fresh();
  const plan = recordingPlan(script, { voiceId: 'me' });
  assert.equal(plan.dir, join(home, 'recordings', 'me'));
  assert.equal(plan.lines.length, 2);
  assert.ok(plan.lines.every((l) => !l.done));
  assert.equal(plan.lines[0]!.file, recordingName('Hello there.'));
  const list = readFileSync(join(plan.dir, 'to-record.txt'), 'utf8');
  assert.ok(list.includes(`${plan.lines[0]!.file}\tHello there.`));
});

test('recording plan: recorded lines are marked done, and the list shrinks to what is missing', () => {
  const home = fresh();
  const first = recordingPlan(script, { voiceId: 'me' });
  writeFileSync(join(first.dir, first.lines[0]!.file), 'wav');
  const second = recordingPlan(script, { voiceId: 'me' });
  assert.deepEqual(second.lines.map((l) => l.done), [true, false]);
  assert.equal(readFileSync(join(second.dir, 'to-record.txt'), 'utf8').trim().split('\n').length, 1);
});

test('recording plan: a bad voice id is refused and nothing is written', () => {
  const home = fresh();
  mkdirSync(home, { recursive: true });
  assert.throws(() => recordingPlan(script, { voiceId: '../x' }), /Invalid voice id/);
  assert.ok(!existsSync(join(home, 'x')));
});
