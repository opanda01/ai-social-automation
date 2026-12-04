import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { temizle } from './bakim.js';

test('temizle: eski ara dosyaları siler, video ve rapor kalır', () => {
  const kok = mkdtempSync(join(tmpdir(), 'bakim-'));
  const dir = join(kok, 'psikoloji', 'eski');
  mkdirSync(dir, { recursive: true });
  for (const f of ['video.mp4', 'rapor.json', 'sesli.json', 'ses.wav']) writeFileSync(join(dir, f), 'x');
  const eski = new Date(Date.now() - 40 * 86_400_000);
  for (const f of ['video.mp4', 'rapor.json', 'sesli.json', 'ses.wav']) utimesSync(join(dir, f), eski, eski);
  assert.equal(temizle(kok), 2);
  assert.ok(existsSync(join(dir, 'video.mp4')) && existsSync(join(dir, 'rapor.json')));
  assert.ok(!existsSync(join(dir, 'ses.wav')));
});
