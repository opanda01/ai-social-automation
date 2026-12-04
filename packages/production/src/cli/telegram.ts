// Telegram kurulum yardımcısı. Token .env'den okunur; ekrana basılmaz.
//   npm run telegram -- --chat-id   → bota son mesaj atan sohbetlerin id'lerini yazar
//   npm run telegram -- --test      → TELEGRAM_CHAT_ID'ye deneme mesajı gönderir
import { parseArgs } from 'node:util';
import { cliArgs } from '@ro/core';
import { notifierFromEnv } from '../notify.js';

const { values: a } = parseArgs({
  args: cliArgs(),
  options: {
    'chat-id': { type: 'boolean', default: false },
    test: { type: 'boolean', default: false },
  },
});

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is missing in .env. Get a token from @BotFather (/newbot) and add it to .env yourself.');
  process.exit(1);
}

if (a.test) {
  if (!process.env.TELEGRAM_CHAT_ID) {
    console.error('TELEGRAM_CHAT_ID is missing. First run: npm run telegram -- --chat-id');
    process.exit(1);
  }
  await notifierFromEnv().send('✅ Telegram connection works.');
  console.log('Test message sent. Check your phone.');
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
  console.error(`Telegram error: ${json.description ?? res.status} (is the token correct?)`);
  process.exit(1);
}
const chats = new Map<number, string>();
for (const u of json.result ?? []) {
  const c = u.message?.chat;
  if (c) chats.set(c.id, `${c.type}: ${c.first_name ?? c.title ?? ''}`);
}
if (!chats.size) {
  console.log('No messages yet. Open your bot in Telegram, say hello, then run this again.');
} else {
  console.log('Chats that messaged the bot (put yours in .env as TELEGRAM_CHAT_ID):');
  for (const [id, who] of chats) console.log(`  ${id}   (${who})`);
}
