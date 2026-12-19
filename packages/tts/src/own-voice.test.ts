import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { OwnVoiceProvider, recordingName } from './own-voice.js';
import { ROOT, configurePaths } from './paths.js';
import { providerFor, registerProvider } from './providers.js';

test('own voice: lists all missing lines at once, then uses the recordings', async () => {
  const base = mkdtempSync(join(tmpdir(), 'ro-voice-'));
  try {
    const p = new OwnVoiceProvider('me', base);
    await assert.rejects(p.prepare(['one', 'two']), /2 recording\(s\) missing/);
    assert.match(readFileSync(join(p.dir, 'to-record.txt'), 'utf8'), /\tone\n.*\ttwo\n/);
    writeFileSync(join(p.dir, recordingName('one')), 'fake wav');
    await p.synthesize('one', join(base, 'out.wav'));
    assert.equal(readFileSync(join(base, 'out.wav'), 'utf8'), 'fake wav');
    assert.equal(p.publishable, true);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('voice ids cannot escape the recordings folder', () => {
  assert.throws(() => new OwnVoiceProvider('../x'), /Invalid voice id/);
});

test('providers can be registered; unknown names are rejected', () => {
  assert.throws(() => providerFor('toString', null), /Unknown TTS provider/);
  registerProvider('test-voice', (voiceId) => ({ id: 'test-voice', voiceId: voiceId ?? 'a', license: '-', publishable: false, synthesize: async () => {} }));
  assert.equal(providerFor('test-voice', 'b').voiceId, 'b');
});

test('own voice: recordings live under the work folder the library was pointed at', () => {
  const before = { root: ROOT, cache: join(ROOT, '.cache'), videoPublic: join(ROOT, 'packages', 'video', 'public') };
  const home = join(tmpdir(), 'ro-home-test');
  try {
    configurePaths({ ...before, root: home });
    assert.equal(new OwnVoiceProvider('me').dir, join(home, 'recordings', 'me'));
  } finally {
    configurePaths(before);
  }
});
