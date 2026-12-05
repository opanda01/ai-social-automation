import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getEnv, isSet, setEnv } from './env.mjs';

test('empty values and comment-only values are not "set"', () => {
  const env = ['A=', 'B=   # comment', 'C=value', 'D=', 'something', 'E=s3cr3t'].join('\r\n');
  assert.deepEqual(['A', 'B', 'C', 'D', 'E', 'F'].map((k) => isSet(env, k)), [false, false, true, false, true, false]);
});

test('setEnv replaces or adds a value and getEnv reads it back', () => {
  let env = setEnv('A=\r\nB=2\r\n', 'A', 'x$&y');
  assert.equal(env, 'A=x$&y\r\nB=2\r\n');
  env = setEnv(env, 'C', 'has # hash\nD=injected');
  assert.equal(getEnv(env, 'C'), 'has # hashD=injected');
  assert.equal(getEnv(env, 'D'), '');
});
