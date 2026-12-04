import type { Platform } from '@ro/core';
import type { PlatformAdapter } from './adapter.js';
import { InstagramAdapter } from './instagram/index.js';

export type { PlatformAdapter } from './adapter.js';
export { InstagramAdapter, InstagramApiError, REEL_METRICS, findManualUpload, type RecentMedia } from './instagram/index.js';

const registry: Partial<Record<Platform, PlatformAdapter>> = {
  instagram: new InstagramAdapter(),
  // youtube, linkedin, tiktok: ileride adaptör olarak eklenecek
};

/** Adds (or replaces) the adapter of a platform. The worker's publish jobs still use Instagram directly. */
export function registerAdapter(adapter: PlatformAdapter): void {
  registry[adapter.platform] = adapter;
}

export function adapterFor(p: Platform): PlatformAdapter {
  const a = registry[p];
  if (!a) throw new Error(`No adapter for ${p} yet`);
  return a;
}
