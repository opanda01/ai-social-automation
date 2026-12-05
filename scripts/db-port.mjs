// Picks a free local port for the database, so an existing PostgreSQL does not break the setup.
import { connect } from 'node:net';
import { getEnv, setEnv } from './env.mjs';

/** True if nothing answers on this local port. */
export const isFree = (port) =>
  new Promise((resolve) => {
    const socket = connect({ port, host: '127.0.0.1' });
    const done = (free) => {
      socket.destroy();
      resolve(free);
    };
    socket.once('connect', () => done(false));
    socket.once('error', () => done(true));
    socket.setTimeout(2000, () => done(false));
  });

export async function freePort(start, free = isFree) {
  for (let port = start; port < start + 20; port++) if (await free(port)) return port;
  throw new Error(`No free port between ${start} and ${start + 19}`);
}

/** The .env text using this port. A DATABASE_URL that points elsewhere is left alone. */
export function withDbPort(env, port) {
  const url = getEnv(env, 'DATABASE_URL');
  const local = /^(postgres:\/\/ro:ro@(?:localhost|127\.0\.0\.1):)\d+(\/reels)$/;
  if (url && !local.test(url)) return env;
  return setEnv(setEnv(env, 'DB_PORT', port), 'DATABASE_URL', url ? url.replace(local, `$1${port}$2`) : `postgres://ro:ro@localhost:${port}/reels`);
}
