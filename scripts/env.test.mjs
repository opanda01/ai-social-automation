import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSet } from './env.mjs';

test('empty values and comment-only values are not "set"', () => {
  const env = ['A=', 'B=   # comment', 'C=value', 'D=', 'something', 'E=s3cr3t'].join('\r\n');
  assert.deepEqual(['A', 'B', 'C', 'D', 'E', 'F'].map((k) => isSet(env, k)), [false, false, true, false, true, false]);
});
