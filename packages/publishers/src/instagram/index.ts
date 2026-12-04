import type { Account, PublishRef, PublishStatus, ValidationResult, Variant } from '@ro/core';
import type { PlatformAdapter } from '../adapter.js';

const VERSION = process.env.IG_GRAPH_VERSION ?? 'v24.0';
const BASE = `https://graph.instagram.com/${VERSION}`;

/** Plan, "Analitik" tablosundaki Reels metrikleri. */
export const REEL_METRICS = [
  'views',
  'reach',
  'ig_reels_avg_watch_time',
  'ig_reels_video_view_total_time',
  'reels_skip_rate',
  'shares',
  'saved',
  'likes',
  'comments',
  'reposts',
] as const;

export interface RecentMedia {
  id: string;
  caption?: string;
  media_type: string;
  media_product_type?: string; // REELS | FEED | STORY
  timestamp: string;
  permalink: string;
}

/** Elle yüklenen gönderiyi bizim videomuzla eşleştirir: açıklamanın ilk dolu satırı aynı ve gönderi paketten sonra. */
export function findManualUpload(media: RecentMedia[], caption: string, notBefore: Date): RecentMedia | undefined {
  const first = (s: string | undefined) =>
    (s ?? '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find(Boolean)
      ?.replace(/\s+/g, ' ')
      .toLocaleLowerCase('tr') ?? '';
  const want = first(caption);
  if (!want) return undefined;
  return media.find((m) => m.media_product_type !== 'STORY' && new Date(m.timestamp) >= notBefore && first(m.caption) === want);
}

export class InstagramApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, token: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  const body = new URLSearchParams({ ...params, access_token: token });
  const res =
    method === 'GET'
      ? await fetch(`${url}?${body}`)
      : await fetch(url, { method: 'POST', body });
  const json = (await res.json()) as T & { error?: { message: string } };
  if (!res.ok || json.error) {
    throw new InstagramApiError(json.error?.message ?? `HTTP ${res.status}`, res.status, json);
  }
  return json;
}

export class InstagramAdapter implements PlatformAdapter {
  readonly platform = 'instagram' as const;

  capabilities() {
    return {
      maxDurationSec: 180,
      scheduling: false, // zamanlamayı kendi kuyruğumuz yapar
      // Meta dokümanı (1 Ara 2026): container parametresi is_ai_generated, Instagram Login'de de var.
      // Telefonda etiketin gerçekten göründüğü test edilene kadar kapalı (AI_ETIKETI_API=acik ile açılır);
      // kapalıyken aiLabel=true videolar elle yayın akışına düşer (Telegram paketi).
      aiLabelViaApi: process.env.AI_ETIKETI_API === 'acik',
      metrics: [...REEL_METRICS],
    };
  }

  validate(v: Variant): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    if (!v.approved) errors.push('No human approval');
    if (v.durationSec < 3 || v.durationSec > this.capabilities().maxDurationSec) errors.push(`Invalid duration: ${v.durationSec}s`);
    if (v.width * 16 !== v.height * 9) warnings.push(`Not 9:16: ${v.width}x${v.height}`);
    if (v.caption.length > 2200) errors.push('Caption is longer than 2200 characters');
    if ((v.caption.match(/#/g) ?? []).length > 30) errors.push('30+ hashtag');
    if (v.aiLabel && !this.capabilities().aiLabelViaApi) errors.push('The AI label cannot be set through the API → publish by hand');
    if (!v.videoUrl.startsWith('https://')) errors.push('video_url must be a public https address');
    return { ok: errors.length === 0, errors, warnings };
  }

  /** Adım 1: container oluştur. Yayın, container FINISHED olunca publishContainer ile yapılır. */
  async publish(v: Variant, a: Account, _idempotencyKey: string): Promise<PublishRef> {
    // Idempotency DB'de garanti edilir (publication.idempotency_key UNIQUE);
    // worker aynı anahtar için container_id varsa yeni container açmaz.
    const check = this.validate(v);
    if (!check.ok) throw new Error(`Validation failed: ${check.errors.join('; ')}`);

    const params: Record<string, string> = {
      media_type: 'REELS',
      video_url: v.videoUrl,
      caption: v.caption,
      share_to_feed: 'true',
    };
    if (v.aiLabel) params.is_ai_generated = 'true'; // AI kullanımı beyanı (Instagram'da "AI bilgisi" etiketi)
    if (v.trial) params.trial_params = JSON.stringify({ graduation_strategy: v.trial.graduationStrategy });

    const { id } = await call<{ id: string }>('POST', `/${a.platformUserId}/media`, a.accessToken, params);
    return { platform: 'instagram', containerId: id };
  }

  async getStatus(ref: PublishRef, a: Account): Promise<PublishStatus> {
    if (ref.postId) return { state: 'published', postId: ref.postId };
    if (!ref.containerId) return { state: 'failed', reason: 'containerId is missing' };
    const r = await call<{ status_code: string; status?: string }>('GET', `/${ref.containerId}`, a.accessToken, {
      fields: 'status_code,status',
    });
    switch (r.status_code) {
      case 'FINISHED':
        return { state: 'ready' };
      case 'IN_PROGRESS':
        return { state: 'processing' };
      case 'EXPIRED':
        return { state: 'expired' }; // container 24 saatte geçersiz olur
      default:
        return { state: 'failed', reason: r.status ?? r.status_code };
    }
  }

  /** Adım 3: FINISHED container'ı yayınla. */
  async publishContainer(ref: PublishRef, a: Account): Promise<PublishRef> {
    const { id } = await call<{ id: string }>('POST', `/${a.platformUserId}/media_publish`, a.accessToken, {
      creation_id: ref.containerId!,
    });
    return { ...ref, postId: id };
  }

  /** Hesabın son gönderileri (elle yüklenen Reels'i bulmak için). */
  async recentMedia(a: Account, limit = 10): Promise<RecentMedia[]> {
    const r = await call<{ data: RecentMedia[] }>('GET', `/${a.platformUserId}/media`, a.accessToken, {
      fields: 'id,caption,media_type,media_product_type,timestamp,permalink',
      limit: String(limit),
    });
    return r.data;
  }

  async fetchMetrics(ref: PublishRef, a: Account) {
    if (!ref.postId) throw new Error('postId is missing');
    const raw = await call<{ data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(
      'GET',
      `/${ref.postId}/insights`,
      a.accessToken,
      { metric: REEL_METRICS.join(',') },
    );
    const values: Record<string, number | null> = {};
    for (const m of REEL_METRICS) values[m] = null; // boş yanıt = veri yok, sıfır değil
    for (const d of raw.data) {
      const v = d.total_value?.value ?? d.values?.[0]?.value;
      values[d.name] = typeof v === 'number' ? v : null;
    }
    return { values, raw };
  }

  async refreshAuth(a: Account) {
    const url = `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(a.accessToken)}`;
    const res = await fetch(url);
    const json = (await res.json()) as { access_token?: string; expires_in?: number; error?: { message: string } };
    if (!res.ok || !json.access_token) throw new InstagramApiError(json.error?.message ?? 'Token yenilenemedi', res.status, json);
    return { accessToken: json.access_token, expiresAt: new Date(Date.now() + (json.expires_in ?? 0) * 1000) };
  }
}
