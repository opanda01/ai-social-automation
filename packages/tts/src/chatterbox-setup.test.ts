import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chatterboxDoctor } from './chatterbox-setup.js';

test('doctor says what is missing and how to fix it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-doc-'));
  try {
    const checks = await chatterboxDoctor({ python: join(dir, 'no-python'), reference: join(dir, 'no.wav') });
    assert.equal(checks.length, 2);
    assert.match(checks[0]!.detail, /voice setup chatterbox/);
    assert.match(checks[1]!.detail, /CHATTERBOX_REFERENCE/);
    assert.ok(checks.every((c) => !c.ok));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('doctor checks the length of the reference voice', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sib-doc-'));
  try {
    const wav = (sec: number) => {
      const n = Math.round(16000 * sec) * 2;
      const b = Buffer.alloc(44 + n);
      b.write('RIFF', 0);
      b.write('WAVEfmt ', 8);
      b.writeUInt32LE(32000, 28);
      b.write('data', 36);
      b.writeUInt32LE(n, 40);
      return b;
    };
    writeFileSync(join(dir, 'short.wav'), wav(2));
    writeFileSync(join(dir, 'good.wav'), wav(12));
    const py = join(dir, 'x');
    assert.equal((await chatterboxDoctor({ python: py, reference: join(dir, 'short.wav') }))[1]!.ok, false);
    assert.equal((await chatterboxDoctor({ python: py, reference: join(dir, 'good.wav') }))[1]!.ok, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
