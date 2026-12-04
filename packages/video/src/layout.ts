/** Ortak Reels ölçüleri (docs/video-tasarim-plani.md §2.1). */
export const W = 1080;
export const H = 1920;
export const FPS = 30;

/** Instagram arayüzünün kapattığı alanlar; önemli içerik bunların içinde kalır. */
export const SAFE = { top: 220, bottom: 420, right: 140, left: 60 } as const;

export const sec = (s: number) => Math.round(s * FPS);
