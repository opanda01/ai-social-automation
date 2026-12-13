import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KILL_CANCEL, KILL_RESUME, handleKillButton, handleKillMessage, parseKillCommand, type KillDeps } from './kill-komut.js';

const me = '111';
function fake(env = false) {
  const log: string[] = [];
  const d: KillDeps = {
    chatId: me,
    send: async (t) => void log.push(`send:${t.slice(0, 11)}`),
    askConfirm: async () => void log.push('askConfirm'),
    set: async (on) => void log.push(`set:${on}`),
    state: async () => ({ on: env, env, database: false }),
    heldCount: async () => 2,
    requeue: async () => (log.push('requeue'), 2),
  };
  return { d, log };
}

test('command parsing: both languages, bot suffix, upper case', () => {
  assert.equal(parseKillCommand('/stop'), 'stop');
  assert.equal(parseKillCommand('/durdur'), 'stop');
  assert.equal(parseKillCommand('/Devam@reels_bot'), 'resume');
  assert.equal(parseKillCommand('/status extra'), 'status');
  assert.equal(parseKillCommand('stop'), null);
  assert.equal(parseKillCommand('/start'), null);
  assert.equal(parseKillCommand('/constructor'), null);
});

test('/stop turns the switch on', async () => {
  const { d, log } = fake();
  assert.equal(await handleKillMessage(me, '/stop', d), true);
  assert.ok(log.includes('set:true'));
});

test('other chats cannot do anything', async () => {
  const { d, log } = fake();
  for (const command of ['/stop', '/resume', '/status']) assert.equal(await handleKillMessage('999', command, d), false);
  assert.equal(await handleKillButton('999', KILL_RESUME, d), 'You cannot decide from this chat.');
  assert.deepEqual(log, []);
});

test('/resume alone only asks for confirmation', async () => {
  const { d, log } = fake();
  await handleKillMessage(me, '/resume', d);
  assert.deepEqual(log, ['askConfirm']);
});

test('confirm button resumes and requeues; cancel does nothing', async () => {
  const a = fake();
  assert.match((await handleKillButton(me, KILL_RESUME, a.d))!, /resumed.*2 held/);
  assert.deepEqual(a.log, ['set:false', 'requeue']);
  const b = fake();
  assert.match((await handleKillButton(me, KILL_CANCEL, b.d))!, /Cancelled/);
  assert.deepEqual(b.log, []);
});

test('.env still on: warns and does not requeue', async () => {
  const { d, log } = fake(true);
  assert.match((await handleKillButton(me, KILL_RESUME, d))!, /still true in \.env/);
  assert.ok(!log.includes('requeue'));
});

test('other buttons are ignored', async () => assert.equal(await handleKillButton(me, 'onay:x', fake().d), null));
