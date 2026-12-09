import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SynthContext, TtsProvider } from './providers.js';
import { voiceRouter } from './router.js';

function fake(id: string, publishable = true) {
  const heard: string[] = [];
  const prepared: string[] = [];
  const p: TtsProvider = {
    id,
    voiceId: `${id}-v`,
    license: `${id} license`,
    publishable,
    synthesize: async (text) => void heard.push(text),
    prepare: async (texts) => void prepared.push(...texts),
  };
  return { p, heard, prepared };
}

test('a line goes to the provider of its speaker, others to the default', async () => {
  const a = fake('a');
  const b = fake('b');
  const r = voiceRouter({ default: a.p, speakers: { mert: b.p } });
  await r.synthesize('hello', 'x.wav', 1, { speaker: 'mert' });
  await r.synthesize('hi', 'x.wav', 1, { speaker: 'ece' });
  await r.synthesize('narration', 'x.wav', 1, {});
  assert.deepEqual(b.heard, ['hello']);
  assert.deepEqual(a.heard, ['hi', 'narration']);
});

test('route tells which real provider voices a line (for spending)', () => {
  const a = fake('a');
  const b = fake('b');
  const r = voiceRouter({ default: a.p, speakers: { mert: b.p } });
  assert.equal(r.route!({ speaker: 'mert' }), b.p);
  assert.equal(r.route!({ speaker: 'toString' }), a.p); // inherited names are not speakers
});

test('a router is publishable only when every voice in it is', () => {
  assert.equal(voiceRouter({ default: fake('a').p, speakers: { x: fake('b').p } }).publishable, true);
  assert.equal(voiceRouter({ default: fake('a').p, speakers: { x: fake('b', false).p } }).publishable, false);
});

test('each provider is prepared only with its own lines', async () => {
  const a = fake('a');
  const b = fake('b');
  const r = voiceRouter({ default: a.p, speakers: { mert: b.p } });
  const ctx: SynthContext[] = [{ speaker: 'mert' }, { speaker: 'ece' }, {}];
  await r.prepare!(['one', 'two', 'three'], ctx);
  assert.deepEqual(b.prepared, ['one']);
  assert.deepEqual(a.prepared, ['two', 'three']);
});
