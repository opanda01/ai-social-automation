import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cliArgs } from './args.js';

test('English options map to the original names; values are left alone', () => {
  assert.deepEqual(cliArgs(['--niche', 'x', '--no-source-check', '--topic=a b', '--nis', 'y']), ['--nis', 'x', '--no-kaynak-kontrolu', '--konu=a b', '--nis', 'y']);
  assert.deepEqual(cliArgs(['--decision', 'approve', '--note', 'approve', '--toString']), ['--karar', 'onayla', '--not', 'approve', '--toString']);
});
