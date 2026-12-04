import { readFileSync } from 'node:fs';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { OpenVideo, VideoHost } from './index.js';

/**
 * S3 uyumlu depolama (Cloudflare R2). Video yüklenir, süreli imzalı GET adresi verilir.
 * close(): Instagram çekmeyi bitirdikten sonra nesne silinir (depolama kotası dolmasın; yerel kopya kalır).
 */
export class S3Host implements VideoHost {
  readonly kind = 's3' as const;
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
    private readonly ttlSec: number,
  ) {}

  static fromEnv(env: NodeJS.ProcessEnv): S3Host {
    const need = ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const;
    const missing = need.filter((k) => !env[k]);
    if (missing.length) throw new Error(`Missing in .env for VIDEO_HOST=s3: ${missing.join(', ')}`);
    const client = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION || 'auto',
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY! },
    });
    return new S3Host(client, env.S3_BUCKET!, Number(env.SIGNED_URL_TTL_SEC || 3600));
  }

  async open(localPath: string, key: string): Promise<OpenVideo> {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: readFileSync(localPath), ContentType: 'video/mp4' }),
    );
    const url = await getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: this.ttlSec });
    let closed = false;
    return {
      url,
      close: async () => {
        if (closed) return;
        closed = true;
        await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
      },
    };
  }
}
