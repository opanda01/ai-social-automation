import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Account, Variant } from '@ro/core';
import { InstagramAdapter, findManualUpload, type RecentMedia } from './index.js';

const account = { platformUserId: '123', accessToken: 'tok' } as Account;
const variant: Variant = {
  id: 'v',
  contentId: 'c',
  platform: 'instagram',
  videoUrl: 'https://x/v.mp4',
  caption: 'Merhaba',
  durationSec: 30,
  width: 1080,
  height: 1920,
  aiLabel: true,
  approved: true,
};

test('AI etiketi: AI_ETIKETI_API kapalıyken API yolu reddedilir (elle akışa düşer)', () => {
  delete process.env.AI_ETIKETI_API;
  const ig = new InstagramAdapter();
  assert.equal(ig.capabilities().aiLabelViaApi, false);
  assert.match(ig.validate(variant).errors.join(), /AI etiketi/);
});

test('AI etiketi: açıkken container isteğine is_ai_generated=true eklenir', async () => {
  process.env.AI_ETIKETI_API = 'acik';
  const sent: URLSearchParams[] = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    sent.push(init!.body as URLSearchParams);
    return new Response(JSON.stringify({ id: 'cont-1' }), { status: 200 });
  }) as typeof fetch;
  try {
    const ref = await new InstagramAdapter().publish(variant, account, 'k');
    assert.equal(ref.containerId, 'cont-1');
    assert.equal(sent[0]!.get('is_ai_generated'), 'true');
    assert.equal(sent[0]!.get('media_type'), 'REELS');
    sent.length = 0;
    await new InstagramAdapter().publish({ ...variant, aiLabel: false }, account, 'k');
    assert.equal(sent[0]!.get('is_ai_generated'), null);
  } finally {
    globalThis.fetch = orig;
    delete process.env.AI_ETIKETI_API;
  }
});

test('elle yüklenen gönderi açıklamanın ilk satırıyla ve paketten sonra olmasıyla eşleşir', () => {
  const sent = new Date('2026-12-05T12:00:00Z');
  const media: RecentMedia[] = [
    { id: 'eski', caption: 'Diyojen ve İskender\n#tarih', media_type: 'VIDEO', media_product_type: 'REELS', timestamp: '2026-12-01T10:00:00+0000', permalink: 'p0' },
    { id: 'story', caption: 'Diyojen ve İskender', media_type: 'VIDEO', media_product_type: 'STORY', timestamp: '2026-12-05T12:05:00+0000', permalink: 'p1' },
    { id: 'yeni', caption: '  diyojen  VE iskender \n\nfarklı ikinci satır', media_type: 'VIDEO', media_product_type: 'REELS', timestamp: '2026-12-05T12:10:00+0000', permalink: 'p2' },
  ];
  assert.equal(findManualUpload(media, 'Diyojen ve İskender\n\n#psikoloji', sent)?.id, 'yeni');
  assert.equal(findManualUpload(media, 'Başka bir video', sent), undefined);
  assert.equal(findManualUpload(media, '', sent), undefined);
});
