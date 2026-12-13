import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { copyBackup, backupMissing } from './bakim.js';

const temp = () => mkdtempSync(join(tmpdir(), 'backup-'));
const age = (file: string, days: number, now = Date.now()) => utimesSync(file, new Date(now - days * 86_400_000), new Date(now - days * 86_400_000));

test('no second folder set: nothing is copied', () => {
  const source = join(temp(), 'reels-2026-12-09.sql');
  writeFileSync(source, 'x');
  assert.equal(copyBackup(source, undefined), null);
  assert.equal(copyBackup(source, '   '), null);
});

test('copies into the folder, creating it', () => {
  const source = join(temp(), 'reels-2026-12-09.sql');
  writeFileSync(source, 'data-123');
  const copy = copyBackup(source, join(temp(), 'second', 'place'))!;
  assert.equal(readFileSync(copy, 'utf8'), 'data-123');
});

test('removes backups older than 14 days there, nothing else', () => {
  const source = join(temp(), 'reels-2026-12-09.sql');
  writeFileSync(source, 'new');
  const target = temp();
  const [old, recent, other] = ['reels-2026-11-01.sql', 'reels-2026-12-05.sql', 'notes.txt'].map((n) => join(target, n)) as [string, string, string];
  for (const f of [old, recent, other]) writeFileSync(f, 'a');
  age(old, 20);
  age(other, 60);
  copyBackup(source, target);
  assert.equal(existsSync(old), false);
  assert.equal(existsSync(recent), true);
  assert.equal(existsSync(other), true);
});

test('a backup is missing when the newest one is over a day old', () => {
  const dir = temp();
  assert.equal(backupMissing(join(dir, 'nope')), true);
  const file = join(dir, 'reels-2026-12-09.sql');
  writeFileSync(file, 'x');
  assert.equal(backupMissing(dir), false);
  age(file, 2);
  assert.equal(backupMissing(dir), true);
});
