import { spawn } from 'node:child_process';
import { inflateSync } from 'node:zlib';
import type { MediaProbe } from '@ro/pipeline';
import { ffmpeg, ffmpegEnv, measureLufs } from '@ro/tts';

/**
 * Siyah kare: 8×8 küçültülmüş karenin EN PARLAK hücresi bile bu değerin altında (0-255).
 * Ortalama yetmez: koyu zeminli şablonlarda (bulmaca, #0E0E0E) içerikli kareler de ortalamada ~3-25 çıkıyor;
 * ölçümde bu karelerin en parlak hücresi hep ≥ 36, gerçekten boş siyah karede ise < 20.
 */
const BLACK_MAX_LUMA = 24;
const SAMPLE_FPS = 2;

/**
 * Render edilen videoyu ölçer (checks.ts → runChecks girdisi).
 * Remotion'ın ffmpeg'inde ffprobe JSON / blackdetect / rawvideo yok: süre ve boyut ffmpeg çıktısından,
 * siyah kare saniyede 2 küçük (8×8 gri) PNG karenin parlaklığından hesaplanır.
 */
export async function probeVideo(path: string): Promise<MediaProbe> {
  const info = await capture(ffmpeg(), ['-hide_banner', '-i', path], true);
  const dur = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const size = info.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
  if (!dur || !size) throw new Error(`Could not read video info: ${path}`);
  const durationSec = Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]);

  const lumas = await frameMaxLumas(path);
  const blackFrames = lumas.filter((l) => l < BLACK_MAX_LUMA).length;

  return {
    durationSec,
    width: Number(size[1]),
    height: Number(size[2]),
    loudnessLufs: await measureLufs(path),
    blackSec: blackFrames / SAMPLE_FPS,
  };
}

/** Her örnek karenin en parlak hücresi (8×8 gri). */
async function frameMaxLumas(path: string): Promise<number[]> {
  const buf = await captureBuffer(ffmpeg(), ['-v', 'error', '-i', path, '-vf', 'scale=8:8,format=gray', '-r', String(SAMPLE_FPS), '-c:v', 'png', '-f', 'image2pipe', '-']);
  return splitPngs(buf).map((png) => {
    return Math.max(...decodeGrayPng(png));
  });
}

/* ------------------------------ Küçük PNG çözücü ------------------------------ */

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** image2pipe çıktısı art arda PNG'lerdir; IEND parçasına göre bölünür. */
export function splitPngs(buf: Buffer): Buffer[] {
  const out: Buffer[] = [];
  let start = buf.indexOf(SIG);
  while (start !== -1) {
    const iend = buf.indexOf('IEND', start);
    if (iend === -1) break;
    const end = iend + 8; // "IEND" + CRC
    out.push(buf.subarray(start, end));
    start = buf.indexOf(SIG, end);
  }
  return out;
}

/** 8 bit gri tonlu, taramasız PNG → piksel dizisi. Yalnızca bu kontrolün ürettiği PNG'ler için. */
export function decodeGrayPng(png: Buffer): Uint8Array {
  let off = 8;
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  while (off < png.length) {
    const len = png.readUInt32BE(off);
    const type = png.toString('ascii', off + 4, off + 8);
    const data = png.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data[8];
      const colorType = data[9];
      const interlace = data[12];
      if (bitDepth !== 8 || colorType !== 0 || interlace !== 0) throw new Error(`Desteklenmeyen PNG (derinlik ${bitDepth}, renk ${colorType})`);
    } else if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const px = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (width + 1)]!;
    for (let x = 0; x < width; x++) {
      const v = raw[y * (width + 1) + 1 + x]!;
      const a = x > 0 ? px[y * width + x - 1]! : 0;
      const b = y > 0 ? px[(y - 1) * width + x]! : 0;
      const c = x > 0 && y > 0 ? px[(y - 1) * width + x - 1]! : 0;
      let r: number;
      switch (filter) {
        case 0: r = v; break;
        case 1: r = v + a; break;
        case 2: r = v + b; break;
        case 3: r = v + ((a + b) >> 1); break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: throw new Error(`Unknown PNG filter type: ${filter}`);
      }
      px[y * width + x] = r & 0xff;
    }
  }
  return px;
}

/* ------------------------------ Süreç yardımcıları ------------------------------ */

function capture(bin: string, args: string[], allowFail = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { windowsHide: true, env: ffmpegEnv() });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.stdout.resume();
    p.on('error', reject);
    p.on('close', (code) => (code === 0 || allowFail ? resolve(err) : reject(new Error(err.slice(-500)))));
  });
}

function captureBuffer(bin: string, args: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { windowsHide: true, env: ffmpegEnv() });
    const chunks: Buffer[] = [];
    let err = '';
    p.stdout.on('data', (d: Buffer) => chunks.push(d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(err.slice(-500)))));
  });
}
