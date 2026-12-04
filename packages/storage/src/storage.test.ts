import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkFastStart, hostFromEnv, isOpen, release, remember } from './index.js';

function box(type: string, payload = 0) {
  const b = Buffer.alloc(8 + payload);
  b.writeUInt32BE(8 + payload, 0);
  b.write(type, 4, 'latin1');
  return b;
}

test('moov mdat\'tan önceyse faststart kabul edilir, sonraysa reddedilir', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mp4-'));
  const good = join(dir, 'iyi.mp4');
  const bad = join(dir, 'kotu.mp4');
  writeFileSync(good, Buffer.concat([box('ftyp', 8), box('moov', 20), box('mdat', 100)]));
  writeFileSync(bad, Buffer.concat([box('ftyp', 8), box('mdat', 100), box('moov', 20)]));
  assert.deepEqual(checkFastStart(good), { ok: true, order: ['ftyp', 'moov', 'mdat'] });
  assert.equal(checkFastStart(bad).ok, false);
});

test('VIDEO_HOST: varsayılan tünel; s3 eksik ayarı adıyla söyler; bilinmeyen reddedilir', () => {
  assert.equal(hostFromEnv({}).kind, 'tunel');
  assert.throws(() => hostFromEnv({ VIDEO_HOST: 's3', S3_BUCKET: 'b' }), /S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY/);
  assert.equal(hostFromEnv({ VIDEO_HOST: 's3', S3_ENDPOINT: 'https://x', S3_BUCKET: 'b', S3_ACCESS_KEY_ID: 'a', S3_SECRET_ACCESS_KEY: 's' }).kind, 's3');
  assert.throws(() => hostFromEnv({ VIDEO_HOST: 'ftp' }), /bilinmiyor/);
});

test('açık adres bir kez kapatılır; ikinci release bir şey yapmaz', async () => {
  let closed = 0;
  remember('pub-1', { url: 'https://x', close: async () => void closed++ });
  assert.equal(isOpen('pub-1'), true);
  await release('pub-1');
  await release('pub-1');
  assert.equal(closed, 1);
  assert.equal(isOpen('pub-1'), false);
});
