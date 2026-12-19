import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import * as sdk from './index.js';

const DTS = readFileSync(resolve(import.meta.dirname, '../types/index.d.ts'), 'utf8');

/** Names the type file declares: `export function/class/const/...` and `export { a, b }` lists. */
function declared(text: string): Set<string> {
  const names = new Set<string>();
  for (const m of text.matchAll(/^export\s+(?:declare\s+)?(?:abstract\s+)?(?:function|class|const|let|var|interface|type|enum)\s+([A-Za-z0-9_$]+)/gm)) names.add(m[1]!);
  for (const m of text.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm)) {
    for (const part of m[1]!.split(',')) {
      const n = part.trim().split(/\s+as\s+/).pop()!.replace(/^type\s+/, '').trim();
      if (n) names.add(n);
    }
  }
  return names;
}

test('the hand-written type file declares every runtime export of the library (and nothing that is not there)', () => {
  const types = declared(DTS);
  const runtime = Object.keys(sdk);
  const missing = runtime.filter((n) => !types.has(n));
  assert.deepEqual(missing, [], `Exported at runtime but missing from packages/sdk/types/index.d.ts: ${missing.join(', ')}`);

  // Only values are compared this way: a name that is declared as a function or class must exist at runtime
  const values = new Set<string>();
  for (const m of DTS.matchAll(/^export\s+(?:declare\s+)?(?:abstract\s+)?(?:function|class|const)\s+([A-Za-z0-9_$]+)/gm)) values.add(m[1]!);
  const ghosts = [...values].filter((n) => !runtime.includes(n));
  assert.deepEqual(ghosts, [], `Declared in index.d.ts but not exported at runtime: ${ghosts.join(', ')}`);
});

test('the hand-written type file does not import from workspace packages (users do not have them)', () => {
  assert.ok(!/from\s+['"]@ro\//.test(DTS), 'index.d.ts must be self-contained');
});
