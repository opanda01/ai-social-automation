// cloudflared'i .cache/cloudflared/ altına indirir (tek seferlik, ücretsiz, hesap gerekmez).
//   npm run video-adresi:kurulum
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { CLOUDFLARED_EXE } from '../tunnel.js';

const ASSET: Record<string, string> = {
  'win32-x64': 'cloudflared-windows-amd64.exe',
  'linux-x64': 'cloudflared-linux-amd64',
  'linux-arm64': 'cloudflared-linux-arm64',
};

if (existsSync(CLOUDFLARED_EXE)) {
  console.log(`cloudflared already installed: ${version()}`);
  process.exit(0);
}
const asset = ASSET[`${process.platform}-${process.arch}`];
if (!asset) throw new Error(`No automatic install for this system: ${process.platform}-${process.arch}`);

const url = `https://github.com/cloudflare/cloudflared/releases/latest/download/${asset}`;
console.log(`Downloading: ${url}`);
const res = await fetch(url);
if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
mkdirSync(dirname(CLOUDFLARED_EXE), { recursive: true });
writeFileSync(CLOUDFLARED_EXE, Buffer.from(await res.arrayBuffer()));
if (process.platform !== 'win32') chmodSync(CLOUDFLARED_EXE, 0o755);
console.log(`Installed: ${version()}`);

function version() {
  return execFileSync(CLOUDFLARED_EXE, ['--version'], { encoding: 'utf8' }).trim();
}
