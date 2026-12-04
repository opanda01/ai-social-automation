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
    newFormat(root, 'quote-card');
    assert.match(readFileSync(join(root, 'packages/pipeline/src/registry.ts'), 'utf8'), /'quote-card': \{ composition: 'QuoteCard'/);
    assert.match(readFileSync(join(root, 'packages/video/src/Root.tsx'), 'utf8'), /id="QuoteCard"/);
    assert.throws(() => newFormat(root, 'quote-card'), /already/);
    assert.throws(() => newFormat(root, 'mesajlasma'), /already/);
    assert.throws(() => newFormat(root, '../x'), /lowercase/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
