import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { initProject } from './init.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'sib-init-'));

test('init: writes the example, key list, ignore rules and an ES module package.json', () => {
  const d = tmp();
  const r = initProject(d, { language: 'tr' });
  assert.deepEqual(r.created.sort(), ['.env.example', '.gitignore', 'make-video.mjs', 'package.json']);
  assert.match(readFileSync(join(d, 'make-video.mjs'), 'utf8'), /language: 'tr'/);
  assert.equal(JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')).type, 'module');
  const ignore = readFileSync(join(d, '.gitignore'), 'utf8');
  assert.ok(ignore.includes('.env\n') && ignore.includes('.social-inter-box/'));
  assert.ok(!/=\S/.test(readFileSync(join(d, '.env.example'), 'utf8').replace(/#.*/g, '')), 'the key list must hold no real values');
});

test('init: never overwrites; a second run skips everything and adds nothing', () => {
  const d = tmp();
  writeFileSync(join(d, 'make-video.mjs'), '// mine');
  writeFileSync(join(d, 'package.json'), '{"name":"keep"}');
  const first = initProject(d);
  assert.deepEqual(first.skipped.sort(), ['make-video.mjs', 'package.json']);
  assert.equal(readFileSync(join(d, 'make-video.mjs'), 'utf8'), '// mine');
  assert.equal(readFileSync(join(d, 'package.json'), 'utf8'), '{"name":"keep"}');
  const again = initProject(d);
  assert.deepEqual(again.created, []);
});

test('init: appends only the missing lines to an existing .gitignore', () => {
  const d = tmp();
  writeFileSync(join(d, '.gitignore'), 'node_modules\n.env');
  initProject(d);
  const lines = readFileSync(join(d, '.gitignore'), 'utf8').split('\n').filter(Boolean);
  assert.deepEqual(lines, ['node_modules', '.env', '.social-inter-box/', '*.mp4']);
});
