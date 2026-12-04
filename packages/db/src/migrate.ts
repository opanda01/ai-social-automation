// Basit migration koşucu: migrations/*.sql dosyalarını sırayla, bir kez uygular.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { db } from './index.js';

const dir = resolve(import.meta.dirname, '../migrations');
const pool = db();

await pool.query(`CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, at timestamptz DEFAULT now())`);
const done = new Set((await pool.query<{ name: string }>('SELECT name FROM _migrations')).rows.map((r) => r.name));

for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  if (done.has(file)) continue;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(readFileSync(join(dir, file), 'utf8'));
    await client.query('INSERT INTO _migrations (name) VALUES ($1)', [file]);
    await client.query('COMMIT');
    console.log(`✓ ${file}`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
await pool.end();
