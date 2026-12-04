/**
 * İçerik durum makinesi (plan, "Veri modeli"):
 * draft → rendered → checked → approved → scheduled → published → measured
 * Her adım yeniden çalıştırılabilir; geçişler yalnızca bu tabloya göre.
 */
export const CONTENT_STATES = [
  'draft',
  'rendered',
  'checked',
  'approved',
  'scheduled',
  'published',
  'measured',
  'rejected',
  'failed',
] as const;

export type ContentState = (typeof CONTENT_STATES)[number];

const TRANSITIONS: Record<ContentState, readonly ContentState[]> = {
  draft: ['rendered', 'rejected', 'failed'],
  rendered: ['checked', 'draft', 'failed'],
  checked: ['approved', 'rejected', 'draft'],
  approved: ['scheduled', 'rejected'],
  scheduled: ['published', 'approved', 'failed'],
  published: ['measured'],
  measured: ['measured'],
  rejected: ['draft'],
  failed: ['draft', 'rendered', 'checked', 'scheduled'],
};

export function canTransition(from: ContentState, to: ContentState): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: ContentState, to: ContentState): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid state transition: ${from} → ${to}`);
  }
}
