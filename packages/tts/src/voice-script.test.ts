import assert from 'node:assert/strict';
import { test } from 'node:test';
import { speakerOf } from './voice-script.js';

test('the speaker of a scene comes from who (quiz) or from (chat)', () => {
  assert.deepEqual(speakerOf({ props: { who: 'ece' } }), { speaker: 'ece' });
  assert.deepEqual(speakerOf({ props: { from: 'mert', text: 'hi' } }), { speaker: 'mert' });
  assert.deepEqual(speakerOf({ props: { who: 3 } }), {});
  assert.deepEqual(speakerOf({ props: {} }), {});
});
