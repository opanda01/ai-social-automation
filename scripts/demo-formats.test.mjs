import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FORMATS } from './demo-formats.mjs';

const samples = new URL('../packages/video/samples/en/', import.meta.url);

test('every demo format has an English sample, and every sample is in the list (so CI renders it)', () => {
  const files = readdirSync(samples).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
  const known = new Set([...Object.keys(FORMATS), 'characters']); // characters is a still, not a format
  assert.deepEqual(files.filter((f) => !known.has(f)), [], 'a sample that no demo or CI check renders');
  assert.deepEqual(Object.keys(FORMATS).filter((n) => !files.includes(n)), [], 'a demo name without a sample file');
});

test('every composition named in the list exists in Root.tsx', () => {
  const root = readFileSync(new URL('../packages/video/src/Root.tsx', import.meta.url), 'utf8');
  for (const comp of Object.values(FORMATS)) assert.ok(root.includes(`id="${comp}"`), `${comp} is not registered in Root.tsx`);
});
