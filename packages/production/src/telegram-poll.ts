import { applyDecision, type EnqueuePublish } from './approval.js';
import { TelegramNotifier, parseCallback, parseManualCallback, type ManualAction } from './notify.js';
import { kvGet, kvSet } from './repo.js';

const OFFSET_KEY = 'telegram:offset';

/** Elle yayın butonlarının işleyicisi (worker verir: Instagram'a ve kuyruğa erişim orada). */
/** done=true: butonlar kaldırılır. "Yükledim" eşleşme beklerken false döner ki tekrar basılabilsin. */
export type ManualHandler = (action: ManualAction, publicationId: string) => Promise<{ ok: boolean; message: string; done?: boolean }>;

/**
 * Telegram'daki "Onayla / Reddet" ve "Yükledim / Ertele" tıklamalarını işler (worker her dakika çağırır).
 * Güvenlik: yalnızca TELEGRAM_CHAT_ID sohbetinden gelen tıklamalar kabul edilir;
 * botu bulan başka biri onay veremez.
 */
export async function processTelegramDecisions(tg: TelegramNotifier, enqueue?: EnqueuePublish, manual?: ManualHandler): Promise<number> {
  const offset = (await kvGet<number>(OFFSET_KEY)) ?? 0;
  const updates = await tg.callbacks(offset);
  let handled = 0;
  for (const u of updates) {
    const cb = u.callback_query;
    if (cb) {
      const fromChat = String(cb.message?.chat.id ?? '');
      const parsed = parseCallback(cb.data);
      const manualParsed = parseManualCallback(cb.data);
      // Özel sohbette sohbet kimliği = kişinin kimliği. (Grup kullanılırsa gruptaki herkes karar verebilir.)
      if (fromChat !== tg.chatId) {
        await tg.answer(cb.id, 'Bu sohbetten karar verilemez.');
      } else if (parsed) {
        const by = `telegram:${cb.from.username ?? cb.from.id}`;
        const res = await applyDecision(parsed.variantId, parsed.decision, by, undefined, enqueue).catch((e: Error) => ({ ok: false, message: `Hata: ${e.message}` }));
        await tg.answer(cb.id, res.ok ? 'Kaydedildi' : res.message);
        if (cb.message) await tg.markDecided(cb.message.message_id, res.message);
        handled++;
      } else if (manualParsed && manual) {
        const res = await manual(manualParsed.action, manualParsed.publicationId).catch((e: Error) => ({ ok: false, message: `Hata: ${e.message}` }));
        await tg.answer(cb.id, res.message);
        // Butonlar yalnızca iş bitince kalkar (ör. "Yükledim" eşleşme beklerken tekrar basılabilsin)
        if (cb.message && 'done' in res && res.done) await tg.markDecided(cb.message.message_id, res.message);
        handled++;
      } else {
        await tg.answer(cb.id, 'Tanınmayan buton.');
      }
    }
    // Her güncelleme işlendikten hemen sonra ilerlet: çökme olursa aynı tık ikinci kez işlenmez
    await kvSet(OFFSET_KEY, u.update_id + 1);
  }
  return handled;
}
