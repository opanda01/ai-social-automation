import type { Platform } from '@ro/core';
import type { PlatformAdapter } from './adapter.js';
import { InstagramAdapter } from './instagram/index.js';

export type { PlatformAdapter } from './adapter.js';
export { InstagramAdapter, InstagramApiError, REEL_METRICS, findManualUpload, type RecentMedia } from './instagram/index.js';

const registry: Partial<Record<Platform, PlatformAdapter>> = {
  instagram: new InstagramAdapter(),
  // youtube, linkedin, tiktok: ileride adaptör olarak eklenecek
};

export function adapterFor(p: Platform): PlatformAdapter {
  const a = registry[p];
  if (!a) throw new Error(`No adapter for ${p} yet`);
  return a;
}
