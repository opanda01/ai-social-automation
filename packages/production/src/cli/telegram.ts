// Telegram kurulum yardımcısı. Token .env'den okunur; ekrana basılmaz.
//   npm run telegram -- --chat-id   → bota son mesaj atan sohbetlerin id'lerini yazar
//   npm run telegram -- --test      → TELEGRAM_CHAT_ID'ye deneme mesajı gönderir
import { parseArgs } from 'node:util';
import { notifierFromEnv } from '../notify.js';

const { values: a } = parseArgs({
  options: {
    'chat-id': { type: 'boolean', default: false },
    test: { type: 'boolean', default: false },
  },
});

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN .env içinde yok. @BotFather → /newbot ile token alıp .env dosyasına kendiniz yazın.');
  process.exit(1);
}

if (a.test) {
  if (!process.env.TELEGRAM_CHAT_ID) {
    console.error('TELEGRAM_CHAT_ID yok. Önce: npm run telegram -- --chat-id');
    process.exit(1);
  }
  await notifierFromEnv().send('✅ Reels otomasyonu: Telegram bağlantısı çalışıyor.');
  console.log('Deneme mesajı gönderildi. Telefonunuza bakın.');
  process.exit(0);
}

// --chat-id (varsayılan)
const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
const json = (await res.json()) as {
  ok: boolean;
  description?: string;
  result?: { message?: { chat: { id: number; type: string; first_name?: string; title?: string } } }[];
};
if (!json.ok) {
  console.error(`Telegram hatası: ${json.description ?? res.status} (token doğru mu?)`);
  process.exit(1);
}
const chats = new Map<number, string>();
for (const u of json.result ?? []) {
  const c = u.message?.chat;
  if (c) chats.set(c.id, `${c.type}: ${c.first_name ?? c.title ?? ''}`);
}
if (!chats.size) {
  console.log('Henüz mesaj yok. Telegram\'da botunuzu açıp "merhaba" yazın, sonra bu komutu tekrar çalıştırın.');
} else {
  console.log('Bota yazan sohbetler (kendinizinkini .env → TELEGRAM_CHAT_ID olarak yazın):');
  for (const [id, who] of chats) console.log(`  ${id}   (${who})`);
}
