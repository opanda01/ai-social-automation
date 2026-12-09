import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ChatterboxProvider } from './chatterbox.js';

/** A stand-in for chatterbox-server.py that speaks the same protocol. The WAV it writes contains its process id. */
const FAKE = `
import { createInterface } from 'node:readline';
import { writeFileSync } from 'node:fs';
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
if (process.env.FAKE_FATAL) { send({ event: 'fatal', error: 'ImportError: no chatterbox' }); process.exit(1); }
console.log('library noise on stdout is not protocol');
send({ event: 'ready', device: 'cpu', model: 'fake', sr: 24000 });
let busy = 0;
createInterface({ input: process.stdin }).on('line', async (l) => {
  const r = JSON.parse(l);
  busy++;
  if (busy > 1) return send({ id: r.id, ok: false, error: 'concurrent' });
  await new Promise((res) => setTimeout(res, 20));
  busy--;
  if (r.text === 'crash') process.exit(3);
  if (r.text === 'boom') return send({ id: r.id, ok: false, error: 'ValueError: nope' });
  writeFileSync(r.out, Buffer.concat([Buffer.from('RIFF'), Buffer.from(String(process.pid) + ':' + r.lang)]));
  send({ id: r.id, ok: true });
});
`;

function setup(env: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'sib-cb-'));
  const script = join(dir, 'fake.mjs');
  writeFileSync(script, FAKE);
  Object.assign(process.env, env);
  const p = new ChatterboxProvider({ command: { cmd: process.execPath, args: [script] }, idleMs: 0, publishable: true });
  const done = async () => {
    await p.close();
    for (const k of Object.keys(env)) delete process.env[k];
    rmSync(dir, { recursive: true, force: true });
  };
  const read = (f: string) => readFileSync(f).toString('latin1').slice(4);
  return { p, dir, read, done };
}

test('one server answers many lines and gets the language', async () => {
  const t = setup();
  try {
    await t.p.synthesize('hello', join(t.dir, 'a.wav'), 1, { lang: 'en' });
    await t.p.synthesize('merhaba', join(t.dir, 'b.wav'), 1, { lang: 'tr' });
    const [pidA, langA] = t.read(join(t.dir, 'a.wav')).split(':');
    const [pidB, langB] = t.read(join(t.dir, 'b.wav')).split(':');
    assert.equal(pidA, pidB); // the model was loaded once
    assert.deepEqual([langA, langB], ['en', 'tr']);
  } finally {
    await t.done();
  }
});

test('lines sent together are voiced one at a time', async () => {
  const t = setup();
  try {
    await Promise.all(['one', 'two', 'three'].map((x, i) => t.p.synthesize(x, join(t.dir, `${i}.wav`), 1, { lang: 'en' })));
    for (let i = 0; i < 3; i++) assert.match(t.read(join(t.dir, `${i}.wav`)), /:en$/); // none got "concurrent"
  } finally {
    await t.done();
  }
});

test('a line the model rejects gives a clear error and the server keeps working', async () => {
  const t = setup();
  try {
    await t.p.synthesize('ok', join(t.dir, 'a.wav'), 1, { lang: 'en' });
    await assert.rejects(t.p.synthesize('boom', join(t.dir, 'b.wav')), /could not voice the line: ValueError: nope/);
    await t.p.synthesize('again', join(t.dir, 'c.wav'), 1, { lang: 'en' });
    assert.equal(t.read(join(t.dir, 'a.wav')).split(':')[0], t.read(join(t.dir, 'c.wav')).split(':')[0]);
  } finally {
    await t.done();
  }
});

test('if the server dies, that line fails and the next line starts a new one', async () => {
  const t = setup();
  try {
    await t.p.synthesize('ok', join(t.dir, 'a.wav'), 1, { lang: 'en' });
    await assert.rejects(t.p.synthesize('crash', join(t.dir, 'b.wav')), /server stopped \(exit 3\)/);
    await t.p.synthesize('after', join(t.dir, 'c.wav'), 1, { lang: 'en' });
    assert.notEqual(t.read(join(t.dir, 'a.wav')).split(':')[0], t.read(join(t.dir, 'c.wav')).split(':')[0]);
  } finally {
    await t.done();
  }
});

test('a server that cannot start says why', async () => {
  const t = setup({ FAKE_FATAL: '1' });
  try {
    await assert.rejects(t.p.synthesize('x', join(t.dir, 'a.wav')), /could not start: ImportError: no chatterbox.*doctor/);
  } finally {
    await t.done();
  }
});

test('missing reference voice or Python is reported before the slow start', async () => {
  const p = new ChatterboxProvider({ reference: join(tmpdir(), 'nope-ref.wav'), python: join(tmpdir(), 'nope-python') });
  await assert.rejects(p.prepare(), /Reference voice not found/);
  const dir = mkdtempSync(join(tmpdir(), 'sib-cb-'));
  try {
    const ref = join(dir, 'ref.wav');
    writeFileSync(ref, 'x');
    await assert.rejects(new ChatterboxProvider({ reference: ref, python: join(dir, 'nope') }).prepare(), /voice setup chatterbox/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('publishing is your decision: off unless you say so', () => {
  assert.equal(new ChatterboxProvider().publishable, false);
  assert.equal(new ChatterboxProvider({ publishable: true }).publishable, true);
});

test('close stops the server and the process can exit', async () => {
  const t = setup();
  try {
    await t.p.synthesize('x', join(t.dir, 'a.wav'), 1, { lang: 'en' });
    await t.p.close();
    await t.p.synthesize('y', join(t.dir, 'b.wav'), 1, { lang: 'en' }); // starts again
    assert.notEqual(t.read(join(t.dir, 'a.wav')).split(':')[0], t.read(join(t.dir, 'b.wav')).split(':')[0]);
  } finally {
    await t.done();
  }
});
