import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { HttpProvider } from './http.js';

test('http voice: sends the key, writes the WAV, rejects other answers', async () => {
  let auth: string | undefined;
  const server = createServer((req, res) => {
    auth = req.headers.authorization;
    res.end(req.url === '/ok' ? 'RIFFdata' : '{"error":1}');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const out = join(mkdtempSync(join(tmpdir(), 'tts-')), 'a.wav');
  try {
    await new HttpProvider('v', { TTS_URL: `${base}/ok`, TTS_API_KEY: 'k' }).synthesize('hi', out);
    assert.equal(auth, 'Bearer k');
    assert.equal(readFileSync(out, 'utf8'), 'RIFFdata');
    await assert.rejects(new HttpProvider('v', { TTS_URL: `${base}/bad` }).synthesize('hi', out), /WAV/);
    assert.equal(new HttpProvider('v', {}).publishable, false);
  } finally {
    server.close();
  }
});
