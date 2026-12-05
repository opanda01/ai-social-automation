// npm start: setup wizard on the first run, then database, migrations, build, then the worker (produces daily, asks for approval, publishes).
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { getEnv } from './env.mjs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const envFile = new URL('../.env', import.meta.url);
const isSetUp = () => existsSync(envFile) && getEnv(readFileSync(envFile, 'utf8'), 'SETUP_DONE') === 'true';
if (!isSetUp()) {
  if (!process.stdin.isTTY) {
    console.error('Not set up yet. Run npm run setup in a terminal.');
    process.exit(1);
  }
  try {
    execSync('node scripts/setup.mjs', { cwd, stdio: 'inherit', env: { ...process.env, RO_FROM_START: '1' } });
  } catch {
    process.exit(1);
  }
  if (!isSetUp()) process.exit(1);
}

for (const cmd of [
  'docker compose up -d --wait postgres',
  'npm run db:migrate',
  'npm run typecheck',
  'npx tsx --env-file-if-exists=.env apps/worker/src/index.ts',
]) {
  try {
    execSync(cmd, { cwd, stdio: 'inherit' });
  } catch {
    console.error(`✗ "${cmd}" stopped. Check that Docker is running, or run npm run doctor.`);
    process.exit(1);
  }
}
