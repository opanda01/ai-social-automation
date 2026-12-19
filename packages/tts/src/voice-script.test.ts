import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sceneDuration, speakerOf } from './voice-script.js';

test('the speaker of a scene comes from who (quiz) or from (chat)', () => {
  assert.deepEqual(speakerOf({ props: { who: 'ece' } }), { speaker: 'ece' });
  assert.deepEqual(speakerOf({ props: { from: 'mert', text: 'hi' } }), { speaker: 'mert' });
  assert.deepEqual(speakerOf({ props: { who: 3 } }), {});
  assert.deepEqual(speakerOf({ props: {} }), {});
});

test('a voiced scene is the voice plus a breath, but never shorter than its own minimum', () => {
  assert.equal(sceneDuration(2, false), 2.3);
  assert.equal(sceneDuration(2, false, 5), 5);
  assert.equal(sceneDuration(6, false, 5), 6.3);
  assert.equal(sceneDuration(2.4, true), 2.5); // the hook is capped
  assert.equal(sceneDuration(1, true, 2), 2);
});
