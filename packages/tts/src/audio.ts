import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { ffmpeg, ffmpegEnv } from './paths.js';

/** Only ffmpeg needs its own library folder on the path. */
const envFor = (bin: string) => (/^ffmpeg(\.exe)?$/.test(basename(bin)) ? ffmpegEnv() : process.env);

export function run(bin: string, args: string[], input?: string): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { windowsHide: true, env: envFor(bin) });
    let stdout = '';
    let stderr = '';
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr += d));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`${bin} exit code ${code}\n${stderr.slice(-800)}`))));
    if (input !== undefined) p.stdin.end(input, 'utf8');
    else p.stdin.end();
  });
}

/** PCM WAV süresi (sn), başlıktan okunur. */
export function wavDuration(path: string): number {
  const b = readFileSync(path);
  const byteRate = b.readUInt32LE(28);
  // "data" parçasını bul (bazı yazıcılar araya LIST ekler)
  let off = 12;
  while (off < b.length - 8) {
    const id = b.toString('ascii', off, off + 4);
    const size = b.readUInt32LE(off + 4);
    if (id === 'data') return size / byteRate;
    off += 8 + size + (size % 2);
  }
  throw new Error(`WAV data section not found: ${path}`);
}

/** Baştaki ve sondaki sessizliği bulur (Remotion'ın ffmpeg'inde silenceremove yok; silencedetect var). */
async function speechBounds(input: string): Promise<{ start: number; end: number }> {
  const total = wavDuration(input);
  const { stderr } = await run(ffmpeg(), ['-hide_banner', '-nostats', '-i', input, '-af', 'silencedetect=noise=-45dB:d=0.05', '-f', 'null', '-']);
  const starts = [...stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  let start = 0;
  let end = total;
  if (starts.length && starts[0]! <= 0.02 && ends.length) start = Math.max(0, ends[0]! - 0.04);
  const lastStart = starts.at(-1);
  // Son sessizlik dosya sonuna kadar sürüyorsa (bitişi yok ya da bitiş ≈ süre) orada kes
  if (lastStart !== undefined && lastStart > start && (ends.length < starts.length || Math.abs(ends.at(-1)! - total) < 0.03)) end = Math.min(total, lastStart + 0.1);
  return { start, end };
}

/**
 * Konuşmayı yayına hazırlar: baş/son sessizliği kırp, −16 LUFS'a normalize, 48 kHz.
 * Sahne başına −16 hedeflenir; fon müziği eklenince video toplamı ~−14 olur (§2.1 kabul aralığı −16…−12).
 */
export async function prepareVoice(input: string, output: string, lufs = -16): Promise<void> {
  const b = await speechBounds(input);
  await run(ffmpeg(), [
    '-y',
    '-i', input,
    '-af', [`atrim=start=${b.start.toFixed(3)}:end=${b.end.toFixed(3)}`, 'asetpts=PTS-STARTPTS', `loudnorm=I=${lufs}:TP=-1.5:LRA=11`, 'aresample=48000'].join(','),
    '-ac', '1',
    '-c:a', 'pcm_s16le',
    output,
  ]);
}

/** Speeds a WAV up or slows it down without changing the pitch (ffmpeg atempo, 0.5 to 2). */
export async function changeTempo(input: string, output: string, factor: number): Promise<void> {
  if (!(factor >= 0.5 && factor <= 2)) throw new Error(`Tempo ${factor} is outside 0.5 to 2.`);
  await run(ffmpeg(), ['-y', '-i', input, '-af', `atempo=${factor.toFixed(4)}`, '-c:a', 'pcm_s16le', output]);
}

/** Whisper 16 kHz mono WAV ister. */
export async function toWhisperWav(input: string, output: string): Promise<void> {
  await run(ffmpeg(), ['-y', '-i', input, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', output]);
}

/** Entegre loudness (LUFS). ebur128 filtresi yok; loudnorm'un ölçüm çıktısı (input_i) kullanılır. */
export async function measureLufs(path: string): Promise<number> {
  // -vn: videolu dosyada görüntü akışını atla (Remotion'ın ffmpeg'inde null çıkış için görüntü kodlayıcı yok)
  const { stderr } = await run(ffmpeg(), ['-hide_banner', '-nostats', '-i', path, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-']);
  const m = stderr.match(/"input_i"\s*:\s*"(-?[\d.]+|-inf)"/);
  if (!m || m[1] === '-inf') throw new Error('Could not measure loudness');
  return Number(m[1]);
}

/**
 * Videonun sesini hedef loudness'a getirir (EBU R128, iki geçişli loudnorm). Görüntü kopyalanır (yeniden kodlanmaz).
 * Neden: konuşma sahne sahne −14 LUFS'e ayarlı, ama kısa konuşma + uzun sessiz bölümler (ör. bulmaca sayımı)
 * videonun toplamını hedefin altına çekebiliyor (§2.1: −16…−12).
 * Instagram şartları: AAC, 48 kHz, moov başta (+faststart).
 */
export async function normalizeVideoLoudness(inMp4: string, outMp4: string, targetLufs = -14): Promise<{ before: number; after: number }> {
  const { stderr } = await run(ffmpeg(), ['-hide_banner', '-nostats', '-i', inMp4, '-vn', '-af', `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:print_format=json`, '-f', 'null', '-']);
  const json = stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1);
  const m = JSON.parse(json) as Record<string, string>;
  const filter =
    `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}` +
    `:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  await run(ffmpeg(), ['-hide_banner', '-y', '-i', inMp4, '-map', '0:v', '-map', '0:a', '-c:v', 'copy', '-af', filter, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', outMp4]);
  return { before: Number(m.input_i), after: await measureLufs(outMp4) };
}
