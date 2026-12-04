import assert from 'node:assert/strict';
import test from 'node:test';
import { voicePlan } from './voice-plan.js';

const voice = { tts: 'google' as const, voiceId: null, from: '2026-12-08' };

test('ses başlangıç gününden önce video sessiz, uyarı yok', () => {
  assert.deepEqual(voicePlan(voice, '2026-12-07'), { provider: null });
});

test('başlangıç gününde sağlayıcı hazır değilse sessiz kalır ve uyarır, deneme sesine düşmez', () => {
  const p = voicePlan(voice, '2026-12-08');
  assert.equal(p.provider, null);
  assert.match(p.warning ?? '', /hazır değil/);
});
