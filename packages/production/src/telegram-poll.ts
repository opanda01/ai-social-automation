import { db, killSwitchState, setKillSwitch } from '@ro/db';
import { applyDecision, type EnqueuePublish } from './approval.js';
import { handleKillButton, handleKillMessage, type KillDeps } from './kill-komut.js';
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
 * Metin komutları /stop · /resume · /status (yayın durdurma anahtarı) da buradan işlenir.
 * requeue: bekleyen yayınları kuyruğa alan işlev (worker verir); verilmezse worker'ın dakikalık izleyicisi alır.
 */
export async function processTelegramDecisions(tg: TelegramNotifier, enqueue?: EnqueuePublish, manual?: ManualHandler, requeue?: () => Promise<number>): Promise<number> {
  const offset = (await kvGet<number>(OFFSET_KEY)) ?? 0;
  const updates = await tg.callbacks(offset);
  let handled = 0;
  const kill: KillDeps = {
    chatId: tg.chatId,
    send: (t) => tg.send(t),
    askConfirm: (t) => tg.askResume(t),
    set: (on) => setKillSwitch(on),
    state: () => killSwitchState(),
    heldCount: async () => Number((await db().query<{ n: string }>(`SELECT count(*) n FROM publication WHERE status = 'held'`)).rows[0]!.n),
    requeue: requeue ?? (async () => 0),
  };
  for (const u of updates) {
    if (u.message && (await handleKillMessage(String(u.message.chat.id), u.message.text, kill).catch((e) => (console.error('Kill switch command failed', e), false)))) handled++;
    const cb = u.callback_query;
    if (cb) {
      const fromChat = String(cb.message?.chat.id ?? '');
      const parsed = parseCallback(cb.data);
      const manualParsed = parseManualCallback(cb.data);
      const killReply = await handleKillButton(fromChat, cb.data, kill).catch((e: Error) => `Error: ${e.message}`);
      // Özel sohbette sohbet kimliği = kişinin kimliği. (Grup kullanılırsa gruptaki herkes karar verebilir.)
      if (killReply !== null) {
        await tg.answer(cb.id, killReply);
        if (cb.message && fromChat === tg.chatId) await tg.markDecided(cb.message.message_id, killReply);
        handled++;
      } else if (fromChat !== tg.chatId) {
        await tg.answer(cb.id, 'Bu sohbetten karar verilemez.');
      } else if (parsed) {
        const by = `telegram:${cb.from.username ?? cb.from.id}`;
        const res = await applyDecision(parsed.variantId, parsed.decision, by, undefined, enqueue).catch((e: Error) => ({ ok: false, message: `Error: ${e.message}` }));
        await tg.answer(cb.id, res.ok ? 'Kaydedildi' : res.message);
        if (cb.message) await tg.markDecided(cb.message.message_id, res.message);
        handled++;
      } else if (manualParsed && manual) {
        const res = await manual(manualParsed.action, manualParsed.publicationId).catch((e: Error) => ({ ok: false, message: `Error: ${e.message}` }));
        await tg.answer(cb.id, res.message);
        // Butonlar yalnızca iş bitince kalkar (ör. "Yükledim" eşleşme beklerken tekrar basılabilsin)
        if (cb.message && 'done' in res && res.done) await tg.markDecided(cb.message.message_id, res.message);
        handled++;
      } else {
        await tg.answer(cb.id, 'Unknown button.');
      }
    }
    // Her güncelleme işlendikten hemen sonra ilerlet: çökme olursa aynı tık ikinci kez işlenmez
    await kvSet(OFFSET_KEY, u.update_id + 1);
  }
  return handled;
}
