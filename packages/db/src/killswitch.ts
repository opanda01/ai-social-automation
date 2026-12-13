import { db } from './index.js';

type Q = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

export const KILL_KEY = 'GLOBAL_PUBLISH_KILL_SWITCH';
const CACHE_MS = 5_000;

export interface KillState {
  on: boolean;
  env: boolean;
  database: boolean | 'unreadable';
}

let cache: { t: number; state: KillState } | undefined;
let warned = false;

export const resetKillSwitchCache = () => {
  cache = undefined;
  warned = false;
};

export const envKillOn = (env: NodeJS.ProcessEnv = process.env): boolean => {
  const v = env[KILL_KEY]?.trim().toLowerCase();
  return v === 'true' || v === '1';
};

export interface KillOptions {
  q?: Q;
  env?: NodeJS.ProcessEnv;
  now?: () => number;
  warn?: (message: string) => void;
}

/**
 * Yayın durdurma anahtarının gerçek durumu. Güvenli taraf kazanır:
 * .env `true` VEYA veritabanı kaydı `true` → açık. Veritabanı okunamazsa → açık (yayın bekletilir, hata fırlatılmaz; tek uyarı).
 * Sonuç en çok 5 sn önbelleğe alınır.
 */
export async function killSwitchState(o: KillOptions = {}): Promise<KillState> {
  const now = (o.now ?? Date.now)();
  if (cache && now - cache.t < CACHE_MS) return cache.state;
  const env = envKillOn(o.env);
  let database: KillState['database'];
  try {
    const { rows } = await (o.q ?? db()).query(`SELECT value FROM app_setting WHERE key = $1`, [KILL_KEY]);
    database = rows[0]?.value === 'true';
    warned = false;
  } catch {
    database = 'unreadable';
    if (!warned) {
      warned = true;
      (o.warn ?? ((m) => console.warn(`[WARNING] ${m}`)))('Could not read the kill switch from the database: publishing is held to stay safe.');
    }
  }
  const state = { on: env || database === true || database === 'unreadable', env, database };
  cache = { t: now, state };
  return state;
}

export const killSwitchOn = async (o: KillOptions = {}): Promise<boolean> => (await killSwitchState(o)).on;

/** Veritabanı kaydını yazar (`.env` değişmez). */
export async function setKillSwitch(on: boolean, q: Q = db()): Promise<void> {
  await q.query(
    `INSERT INTO app_setting (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [KILL_KEY, on ? 'true' : 'false'],
  );
  cache = undefined;
}
