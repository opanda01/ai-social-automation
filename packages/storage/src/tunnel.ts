import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { Resolver } from 'node:dns/promises';
import { join, resolve } from 'node:path';
import type { OpenVideo, VideoHost } from './index.js';

export const ROOT = resolve(import.meta.dirname, '../../..');
export const CLOUDFLARED_EXE = join(ROOT, '.cache', 'cloudflared', process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');

/**
 * Cloudflare "quick tunnel": hesap ve kart gerektirmez, her açılışta rastgele *.trycloudflare.com adresi verir.
 * Yalnızca tek bir dosya, tahmin edilemez bir yolda sunulur; tünel iş bitince kapanır.
 */
export class TunnelHost implements VideoHost {
  readonly kind = 'tunel' as const;
  constructor(private readonly exe = CLOUDFLARED_EXE) {}

  async open(localPath: string, key: string): Promise<OpenVideo> {
    if (!existsSync(localPath)) throw new Error(`Video file not found: ${localPath}`);
    if (!existsSync(this.exe)) throw new Error('cloudflared is not installed. Run: npm run video-adresi:kurulum');

    const secretPath = `/${randomBytes(16).toString('hex')}/${encodeURIComponent(key.split('/').pop() ?? 'video.mp4')}`;
    const server = await serveOneFile(localPath, secretPath);
    const port = (server.address() as { port: number }).port;

    let proc: ChildProcess | undefined;
    const close = async () => {
      proc?.kill();
      proc = undefined;
      await new Promise<void>((r) => server.close(() => r()));
    };
    try {
      proc = spawn(this.exe, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
      const base = await waitForUrl(proc, 45_000);
      const url = base + secretPath;
      await waitReachable(url, 60_000); // DNS kaydı birkaç saniye sürebilir
      return { url, close };
    } catch (e) {
      await close();
      throw e;
    }
  }
}

/** Yalnızca secretPath için GET/HEAD; Range desteği (Instagram parça parça isteyebilir). */
function serveOneFile(file: string, secretPath: string): Promise<Server> {
  const size = statSync(file).size;
  const server = createServer((req, res) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.url !== secretPath) {
      res.writeHead(404).end();
      return;
    }
    const headers: Record<string, string | number> = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    let start = 0;
    let end = size - 1;
    if (m && (m[1] || m[2])) {
      if (m[1]) {
        start = Number(m[1]);
        end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      } else {
        start = Math.max(0, size - Number(m[2]));
      }
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
        return;
      }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    } else {
      res.writeHead(200, { ...headers, 'Content-Length': size });
    }
    if (req.method === 'HEAD') res.end();
    else createReadStream(file, { start, end }).pipe(res);
  });
  return new Promise((r, j) => server.listen(0, '127.0.0.1', () => r(server)).on('error', j));
}

/** Adres + "Registered tunnel connection" satırı gelene kadar bekler (öncesinde adres henüz çalışmaz). */
function waitForUrl(proc: ChildProcess, ms: number): Promise<string> {
  return new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error('Could not get a tunnel address (timeout)')), ms);
    let url: string | undefined;
    let registered = false;
    const onData = (b: Buffer) => {
      const s = b.toString();
      url ??= /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(s)?.[0];
      registered ||= s.includes('Registered tunnel connection');
      if (url && registered) {
        clearTimeout(timer);
        resolveUrl(url);
      }
    };
    proc.stdout?.on('data', onData);
    proc.stderr?.on('data', onData);
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`cloudflared exited (code ${code})`));
    });
  });
}

async function waitReachable(url: string, ms: number) {
  const until = Date.now() + ms;
  let last = '';
  // Yeni adresin DNS kaydı birkaç saniyede yayılır. Sistem çözümleyicisine erken sorulursa Windows
  // "bulunamadı" cevabını önbellekte tutar ve sonraki denemeler de başarısız olur. Bu yüzden önce
  // doğrudan genel DNS'e (önbelleksiz) sor; kayıt görününce HTTP ile dene.
  const resolver = new Resolver();
  resolver.setServers(['1.1.1.1', '8.8.8.8']);
  const host = new URL(url).hostname;
  while (Date.now() < until) {
    if ((await resolver.resolve4(host).catch(() => [])).length) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  await new Promise((r) => setTimeout(r, 3000));
  while (Date.now() < until) {
    try {
      const r = await fetch(url, { method: 'HEAD' });
      if (r.ok) return;
      last = `HTTP ${r.status}`;
    } catch (e) {
      last = `${(e as Error).message} ${((e as Error).cause as Error | undefined)?.message ?? ""}`.trim();
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`Tunnel address unreachable: ${last}`);
}
