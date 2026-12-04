import pg from 'pg';
export { encryptToken, decryptToken } from './crypto.js';

let pool: pg.Pool | undefined;

export function db(): pg.Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL tanımlı değil');
    pool = new pg.Pool({ connectionString: url, max: 10 });
  }
  return pool;
}
