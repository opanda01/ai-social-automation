import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { newFormat } from './new-format.mjs';

test('new-format registers the format and refuses duplicates and bad ids', () => {
  const root = mkdtempSync(join(tmpdir(), 'ro-format-'));
  const repo = resolve(import.meta.dirname, '..');
  try {
    for (const f of ['packages/pipeline/src/registry.ts', 'packages/video/src/Root.tsx']) cpSync(join(repo, f), join(root, f));
    newFormat(root, 'scaffold-probe');
    assert.match(readFileSync(join(root, 'packages/pipeline/src/registry.ts'), 'utf8'), /'scaffold-probe': \{ composition: 'ScaffoldProbe'/);
    assert.match(readFileSync(join(root, 'packages/video/src/Root.tsx'), 'utf8'), /id="ScaffoldProbe"/);
    assert.throws(() => newFormat(root, 'scaffold-probe'), /already/);
    assert.throws(() => newFormat(root, 'mesajlasma'), /already/);
    assert.throws(() => newFormat(root, '../x'), /lowercase/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
