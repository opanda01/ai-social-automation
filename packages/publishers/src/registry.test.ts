import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adapterFor, registerAdapter, type PlatformAdapter } from './index.js';

test('adapters can be registered per platform', () => {
  assert.equal(adapterFor('instagram').platform, 'instagram');
  assert.throws(() => adapterFor('tiktok'), /No adapter for tiktok/);
  const fake = { platform: 'tiktok' } as PlatformAdapter;
  registerAdapter(fake);
  assert.equal(adapterFor('tiktok'), fake);
});
