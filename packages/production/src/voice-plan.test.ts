import assert from 'node:assert/strict';
import test from 'node:test';
import { voicePlan } from './voice-plan.js';

import { registerProvider } from '@ro/tts';

const voice = { tts: 'google' as const, voiceId: null, from: '2026-12-08' };

test('ses başlangıç gününden önce video sessiz, uyarı yok', () => {
  assert.deepEqual(voicePlan(voice, '2026-12-07'), { provider: null });
});

test('başlangıç gününde sağlayıcı hazır değilse sessiz kalır ve uyarır, deneme sesine düşmez', () => {
  const keys = ['GOOGLE_API_KEY', 'GOOGLE_TTS_API_KEY'] as const;
  const saved = keys.map((k) => process.env[k]);
  for (const k of keys) delete process.env[k]; // no key = the provider is not ready
  try {
    const p = voicePlan(voice, '2026-12-08');
    assert.equal(p.provider, null);
    assert.match(p.warning ?? '', /not ready/);
  } finally {
    keys.forEach((k, i) => saved[i] !== undefined && (process.env[k] = saved[i]));
  }
});

test('a named provider is used without a start date', () => {
  registerProvider('my-test', () => ({ id: 'my-test', voiceId: '-', license: '-', publishable: false, synthesize: async () => {} }));
  assert.equal(voicePlan({ tts: 'my-test', voiceId: null }, '2026-12-08').provider?.id, 'my-test');
});
