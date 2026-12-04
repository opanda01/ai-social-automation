import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Token'lar veritabanında AES-256-GCM ile şifreli durur: [12 bayt IV][16 bayt tag][şifreli metin]
function key(): Buffer {
  const k = Buffer.from(process.env.TOKEN_ENC_KEY ?? '', 'base64');
  if (k.length !== 32) throw new Error('TOKEN_ENC_KEY 32 baytlık base64 olmalı');
  return k;
}

export function encryptToken(plain: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]);
}

export function decryptToken(blob: Buffer): string {
  const d = createDecipheriv('aes-256-gcm', key(), blob.subarray(0, 12));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]).toString('utf8');
}
