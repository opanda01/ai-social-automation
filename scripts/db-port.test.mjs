import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { freePort, isFree, withDbPort } from './db-port.mjs';

test('a busy port is detected and skipped', async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  assert.equal(await isFree(port), false);
  server.close();
  assert.equal(await freePort(5432, async (p) => p === 5434), 5434);
});

test('only the default local database address is rewritten', () => {
  const env = withDbPort('DATABASE_URL=postgres://ro:ro@localhost:5432/reels\n', 5433);
  assert.equal(env, 'DATABASE_URL=postgres://ro:ro@localhost:5433/reels\nDB_PORT=5433\n');
  const own = 'DATABASE_URL=postgres://me:pw@db.example.com:5432/x\n';
  assert.equal(withDbPort(own, 5433), own);
});
