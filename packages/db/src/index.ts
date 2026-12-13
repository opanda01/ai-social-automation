import pg from 'pg';
export { encryptToken, decryptToken } from './crypto.js';
export * from './killswitch.js';

let pool: pg.Pool | undefined;

export function db(): pg.Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    pool = new pg.Pool({ connectionString: url, max: 10 });
  }
  return pool;
}
