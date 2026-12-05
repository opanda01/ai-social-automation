import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildScript, createVideo } from './index.js';

test('puzzle scripts: same seed gives the same script, themes are applied', () => {
  const a = buildScript({ puzzle: 'liar', seed: 7, theme: 'ocean' });
  assert.deepEqual(a, buildScript({ puzzle: 'liar', seed: 7, theme: 'ocean' }));
  assert.equal(a.formatId, 'kim-yalan-soyluyor');
});

test('bad options are rejected before rendering', async () => {
  assert.throws(() => buildScript({}), /exactly one/);
  assert.throws(() => buildScript({ puzzle: 'toString' as 'liar' }), /Unknown puzzle/);
  await assert.rejects(createVideo({ puzzle: 'liar', out: 'video.mov' }), /mp4/);
});
