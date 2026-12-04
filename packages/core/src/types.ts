export type Platform = 'instagram' | 'youtube' | 'linkedin' | 'tiktok';

export interface Account {
  id: string;
  nicheId: string;
  platform: Platform;
  /** Platformdaki kullanıcı kimliği (Instagram: ig user id). */
  platformUserId: string;
  handle: string;
  /** Çözülmüş erişim tokenı; yalnızca bellekte tutulur, loglanmaz. */
  accessToken: string;
  tokenExpiresAt: Date;
  timezone: string;
  /** Hesap bazında durdurma anahtarı. */
  publishPaused: boolean;
}

export interface Variant {
  id: string;
  contentId: string;
  platform: Platform;
  /** Herkese açık, imzalı ve süreli URL (Instagram videoyu buradan çeker). */
  videoUrl: string;
  caption: string;
  durationSec: number;
  width: number;
  height: number;
  /** Gerçekçi AI görüntü/ses varsa true; yayında AI etiketi açılmalı. */
  aiLabel: boolean;
  approved: boolean;
  /** Trial Reels: yalnızca takipçi olmayanlara gösterim. */
  trial?: { graduationStrategy: 'MANUAL' | 'SS_PERFORMANCE' };
}

export interface PublishRef {
  platform: Platform;
  /** Instagram: yayın öncesi container id. */
  containerId?: string;
  /** Yayınlandıktan sonraki medya id. */
  postId?: string;
}

export type PublishStatus =
  | { state: 'processing' }
  | { state: 'ready' }
  | { state: 'published'; postId: string }
  | { state: 'failed'; reason: string }
  | { state: 'expired' };

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export interface PlatformCapabilities {
  maxDurationSec: number;
  scheduling: boolean;
  /** Bu platformda AI etiketi API üzerinden ayarlanabiliyor mu? */
  aiLabelViaApi: boolean;
  metrics: string[];
}
