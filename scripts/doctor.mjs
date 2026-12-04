// Reports what is ready and what is missing: npm run doctor. Never prints secret values.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const path = (p) => new URL('../' + p, import.meta.url);
const works = (cmd) => {
  try {
    execSync(cmd, { stdio: 'ignore', timeout: 15000 });
    return true;
  } catch {
    return false;
  }
};
const env = existsSync(path('.env')) ? readFileSync(path('.env'), 'utf8') : '';
const isSet = (key) => new RegExp(`^${key}=[ \t]*[^\s#]`, 'm').test(env);

let missing = 0;
function section(title, checks, required = false) {
  console.log(`\n${title}`);
  for (const [ok, label, fix] of checks) {
    console.log(`  ${ok ? '✓' : required ? '✗' : '-'} ${label}${ok ? '' : ` → ${fix}`}`);
    if (!ok && required) missing++;
  }
}

section('Demo (required)', [
  [Number(process.versions.node.split('.')[0]) >= 22, `Node 22+ (found ${process.versions.node})`, 'install Node 22 or newer'],
  [existsSync(path('node_modules/remotion')), 'Dependencies installed', 'npm install'],
], true);
section('Full pipeline (optional)', [
  [works('docker info'), 'Docker is running', 'install or start Docker'],
  [env !== '', '.env file', 'copy .env.example to .env'],
  [isSet('TOKEN_ENC_KEY'), 'TOKEN_ENC_KEY is set', 'see the command in .env.example'],
]);
section('Notifications and publishing (optional)', [
  [isSet('TELEGRAM_BOT_TOKEN') && isSet('TELEGRAM_CHAT_ID'), 'Telegram approval', 'without it, use the terminal: npm run onay'],
  [isSet('META_APP_ID') && isSet('META_APP_SECRET'), 'Instagram app', 'see docs/hesap-baglama.md'],
]);

console.log(missing ? `\n${missing} required item(s) missing.` : '\nReady for the demo: npm run demo');
process.exit(missing ? 1 : 0);
