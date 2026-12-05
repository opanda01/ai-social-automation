// npm start: database, migrations, build, then the worker (produces daily, asks for approval, publishes).
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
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
