/** Telegram uyarısı: başarısız iş, token süresi, erişim düşüşü. Token yoksa yalnızca loglar. */
export async function alert(text: string, timeoutMs = 10_000): Promise<void> {
  console.warn(`[UYARI] ${text}`);
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text }),
    signal: AbortSignal.timeout(timeoutMs),
  }).catch((e) => console.error('Could not send to Telegram', e));
}
