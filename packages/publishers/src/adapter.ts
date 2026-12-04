import type {
  Account,
  Platform,
  PlatformCapabilities,
  PublishRef,
  PublishStatus,
  ValidationResult,
  Variant,
} from '@ro/core';

/**
 * Plan, "Sistem mimarisi": yeni platform eklerken çekirdeğe dokunulmaz;
 * yalnızca bu arayüzü uygulayan bir adaptör yazılır.
 */
export interface PlatformAdapter {
  platform: Platform;
  capabilities(): PlatformCapabilities;
  validate(v: Variant): ValidationResult;
  publish(v: Variant, a: Account, idempotencyKey: string): Promise<PublishRef>;
  getStatus(ref: PublishRef, a: Account): Promise<PublishStatus>;
  fetchMetrics(ref: PublishRef, a: Account): Promise<{ values: Record<string, number | null>; raw: unknown }>;
  refreshAuth(a: Account): Promise<{ accessToken: string; expiresAt: Date }>;
}
