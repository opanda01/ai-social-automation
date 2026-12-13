import { openAsBlob } from 'node:fs';
import { KILL_CANCEL, KILL_RESUME } from './kill-komut.js';

export interface ReviewMessage {
  variantId: string;
  /** Telegram video açıklaması (≤ 1024 karakter). */
  summary: string;
  videoPath: string;
}

export interface Notifier {
  readonly kind: 'telegram' | 'konsol';
  /** Onay mesajı: video + "Onayla / Reddet" butonları. */
  sendReview(m: ReviewMessage): Promise<{ messageId: number | null }>;
  send(text: string): Promise<void>;
  /** Karar verilince butonları kaldırıp sonucu mesaja ekler. */
  markDecided(messageId: number, text: string): Promise<void>;
  /** Elle yayın paketi: video dosyası + kopyalanacak açıklama + kontrol listesi ve "Yükledim / Ertele". */
  sendManualPackage(m: ManualPackage): Promise<void>;
}

export interface ManualPackage {
  publicationId: string;
  handle: string;
  videoPath: string;
  caption: string;
  aiLabel: boolean;
}

/** Elle yayın paketinin kontrol listesi (Telegram ve konsolda aynı). */
export function manualChecklist(m: ManualPackage): string {
  return [
    `📲 Ready to upload for @${m.handle}`,
    '1) Download the video above and upload it to Instagram as a Reel',
    '2) Paste the caption (separate message) as it is',
    ...(m.aiLabel ? ['3) Advanced settings → turn the "AI label" ON'] : []),
    `${m.aiLabel ? 4 : 3}) Pick the cover frame · do NOT add Instagram music (the video has its own)`,
    'After uploading, tap "Uploaded": the post is found and linked to metrics.',
  ].join('\n');
}

/** Buton verisi: "onay:<variantId>" / "red:<variantId>" (Telegram sınırı 64 bayt; uuid ile 40 bayt). */
export type Decision = 'onay' | 'red';
export function parseCallback(data: string | undefined): { decision: Decision; variantId: string } | null {
  const m = data?.match(/^(onay|red):([0-9a-f-]{36})$/);
  return m ? { decision: m[1] as Decision, variantId: m[2]! } : null;
}

/** Elle yayın butonları: "yukledim:<publicationId>" / "ertele:<publicationId>". */
export type ManualAction = 'yukledim' | 'ertele';
export function parseManualCallback(data: string | undefined): { action: ManualAction; publicationId: string } | null {
  const m = data?.match(/^(yukledim|ertele):([0-9a-f-]{36})$/);
  return m ? { action: m[1] as ManualAction, publicationId: m[2]! } : null;
}

/** TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID varsa Telegram, yoksa konsol. */
export function notifierFromEnv(): Notifier {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  return token && chat ? new TelegramNotifier(token, chat) : new ConsoleNotifier();
}

export class ConsoleNotifier implements Notifier {
  readonly kind = 'konsol' as const;
  async sendReview(m: ReviewMessage) {
    console.log(`\n── WAITING FOR APPROVAL ──\n${m.summary}\nVideo: ${m.videoPath}\nDecide: npm run onay -- --video ${m.variantId} --karar onayla|reddet\n`);
    return { messageId: null };
  }
  async send(text: string) {
    console.warn(`[NOTICE] ${text}`);
  }
  async markDecided() {}
  async sendManualPackage(m: ManualPackage) {
    console.log(`\n── ELLE YÜKLE ──\nVideo: ${m.videoPath}\nAçıklama:\n${m.caption}\n\n${manualChecklist(m)}\nTelegram yok: yükleyince gönderi ölçümlere bağlanmaz (yayın id: ${m.publicationId}).\n`);
  }
}

export class TelegramNotifier implements Notifier {
  readonly kind = 'telegram' as const;
  constructor(
    private readonly token: string,
    readonly chatId: string,
  ) {}

  async call<T>(method: string, body: Record<string, unknown> | FormData): Promise<T> {
    const isForm = body instanceof FormData;
    const res = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: isForm ? undefined : { 'content-type': 'application/json' },
      body: isForm ? body : JSON.stringify(body),
      // Video yüklemesi uzun sürebilir; diğer çağrılar asılı kalmasın
      signal: AbortSignal.timeout(isForm ? 120_000 : 10_000),
    });
    const json = (await res.json()) as { ok: boolean; result: T; description?: string };
    // Token adresin içinde olduğu için hata mesajına URL yazılmaz
    if (!json.ok) throw new Error(`Telegram ${method}: ${json.description ?? res.status}`);
    return json.result;
  }

  async sendReview(m: ReviewMessage) {
    const form = new FormData();
    form.set('chat_id', this.chatId);
    form.set('caption', m.summary.slice(0, 1024));
    form.set('supports_streaming', 'true');
    form.set(
      'reply_markup',
      JSON.stringify({ inline_keyboard: [[{ text: '✅ Onayla', callback_data: `onay:${m.variantId}` }, { text: '❌ Reddet', callback_data: `red:${m.variantId}` }]] }),
    );
    form.set('video', await openAsBlob(m.videoPath), 'video.mp4');
    const msg = await this.call<{ message_id: number }>('sendVideo', form);
    return { messageId: msg.message_id };
  }

  async send(text: string) {
    await this.call('sendMessage', { chat_id: this.chatId, text: text.slice(0, 4000) });
  }

  async markDecided(messageId: number, text: string) {
    await this.call('editMessageReplyMarkup', { chat_id: this.chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } }).catch(() => {});
    await this.call('sendMessage', { chat_id: this.chatId, text, reply_parameters: { message_id: messageId } });
  }

  async sendManualPackage(m: ManualPackage) {
    // sendDocument: Telegram videoyu yeniden sıkıştırmaz, kalite korunur
    const form = new FormData();
    form.set('chat_id', this.chatId);
    form.set('document', await openAsBlob(m.videoPath), `${m.handle}-${m.publicationId.slice(0, 8)}.mp4`);
    form.set('caption', `🎬 @${m.handle} · video to upload by hand`);
    await this.call('sendDocument', form);
    // Açıklama tek başına bir mesaj: uzun basınca tek dokunuşla kopyalanır
    await this.call('sendMessage', { chat_id: this.chatId, text: m.caption.slice(0, 4000) });
    await this.call('sendMessage', {
      chat_id: this.chatId,
      text: manualChecklist(m),
      reply_markup: {
        inline_keyboard: [[{ text: '✅ Uploaded', callback_data: `yukledim:${m.publicationId}` }, { text: '⏰ 1 saat ertele', callback_data: `ertele:${m.publicationId}` }]],
      },
    });
  }

  /** Yeni buton tıklamaları. offset: son işlenen güncelleme + 1 (kv tablosunda saklanır). */
  async callbacks(offset: number) {
    type Update = { update_id: number; callback_query?: { id: string; data?: string; from: { id: number; username?: string }; message?: { message_id: number; chat: { id: number } } }; message?: { message_id: number; text?: string; chat: { id: number } } };
    const updates = await this.call<Update[]>('getUpdates', { offset, timeout: 0, allowed_updates: ['callback_query', 'message'] });
    return updates;
  }

  /** Kill switch açma onayı: iki buton. */
  async askResume(text: string) {
    await this.call('sendMessage', { chat_id: this.chatId, text, reply_markup: { inline_keyboard: [[{ text: '▶️ Yes, resume', callback_data: KILL_RESUME }, { text: '✋ Cancel', callback_data: KILL_CANCEL }]] } });
  }

  async answer(callbackId: string, text: string) {
    await this.call('answerCallbackQuery', { callback_query_id: callbackId, text: text.slice(0, 190) }).catch(() => {});
  }
}
