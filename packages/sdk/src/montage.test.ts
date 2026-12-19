import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { crc32, deflateSync } from 'node:zlib';
import { join } from 'node:path';
import { test } from 'node:test';
import { ffmpeg, ffmpegEnv } from '@ro/tts';
import { buildMontageScript, parseClipInfo, prepareClips } from './montage.js';

const SAMPLE_OUTPUT = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'a.mp4':
  Duration: 00:00:08.04, start: 0.000000, bitrate: 1021 kb/s
  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 1920x1080 [SAR 1:1 DAR 16:9], 1017 kb/s, 24 fps`;

test('clip length and size are read from what ffmpeg prints', () => {
  assert.deepEqual(parseClipInfo(SAMPLE_OUTPUT), { durationSec: 8.04, width: 1920, height: 1080 });
  assert.deepEqual(parseClipInfo(SAMPLE_OUTPUT.replace('00:00:08.04', '00:01:02.50').replace('1920x1080', '720x1280')), { durationSec: 62.5, width: 720, height: 1280 });
  assert.equal(parseClipInfo('Invalid data found when processing input'), undefined);
});

/** A plain grey PNG (the bundled ffmpeg has no test-picture sources, but it reads PNG files). */
function solidPng(w: number, h: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0);
    b.write(type, 4, 'latin1');
    data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
    return b;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w, 0);
  header.writeUInt32BE(h, 4);
  header[8] = 8; // 8 bits per channel
  header[9] = 2; // RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 90)]);
  const pixels = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}

/** A few seconds of plain grey, made with the same ffmpeg the library uses. */
function makeClip(file: string, seconds: number, size: string) {
  const [w, h] = size.split('x').map(Number) as [number, number];
  const png = `${file}.png`;
  writeFileSync(png, solidPng(w, h));
  execFileSync(ffmpeg(), ['-y', '-v', 'error', '-loop', '1', '-framerate', '24', '-i', png, '-t', String(seconds), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file], { env: ffmpegEnv() });
}

test('clips are probed, copied once into the work folder and described in the script', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ro-montage-'));
  try {
    const a = join(dir, 'a.mp4');
    const b = join(dir, 'b.mp4');
    const c = join(dir, 'c.mp4');
    makeClip(a, 4, '640x360'); // wide
    makeClip(b, 4, '360x640');
    makeClip(c, 4, '360x640');
    const pub = join(dir, 'public');
    const clips = await prepareClips([a, b, c], pub, { aiGenerated: true });
    assert.equal(clips.length, 3);
    assert.ok(Math.abs(clips[0]!.durationSec - 4) < 0.2);
    assert.equal(clips[0]!.wide, true);
    assert.equal(clips[1]!.wide, undefined);
    assert.equal(clips[1]!.aiGenerated, true);
    assert.ok(clips.every((k) => existsSync(join(pub, k.src))));
    assert.deepEqual((await prepareClips([a, b, c], pub)).map((k) => k.src), clips.map((k) => k.src)); // same files, same copies

    const script = await buildMontageScript({ clips: [a, b, c], hook: 'One day here.', closing: 'Who comes along?' }, pub);
    assert.equal(script.formatId, 'klip-montaj');
    assert.equal(script.scenes[0]!.onScreenText, 'One day here.');

    await assert.rejects(buildMontageScript({ clips: [a, b], hook: 'x', closing: 'y' }, pub), /needs 3-4/);
    writeFileSync(join(dir, 'notes.txt'), 'x');
    await assert.rejects(prepareClips([join(dir, 'notes.txt')], pub), /must be an .mp4/);
    await assert.rejects(prepareClips([join(dir, 'missing.mp4')], pub), /not found/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
