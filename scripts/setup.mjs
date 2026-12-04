// First-time setup: npm run setup. Creates .env and an encryption key. Never overwrites a value and never prints secrets.
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const env = new URL('../.env', import.meta.url);
if (existsSync(env)) console.log('.env already exists; keeping it.');
else {
  copyFileSync(new URL('../.env.example', import.meta.url), env);
  console.log('Created .env from .env.example.');
}

const text = readFileSync(env, 'utf8');
const empty = /^TOKEN_ENC_KEY=[ \t]*(?=\r?$)/m;
if (empty.test(text)) {
  writeFileSync(env, text.replace(empty, `TOKEN_ENC_KEY=${randomBytes(32).toString('base64')}`));
  console.log('Generated TOKEN_ENC_KEY. Back it up: saved account tokens cannot be read without it.');
}

try {
  execSync('node scripts/doctor.mjs', { cwd: new URL('../', import.meta.url), stdio: 'inherit' });
} catch {
  process.exitCode = 1;
}
