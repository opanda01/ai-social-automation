import { join } from 'node:path';
import type { PgBoss } from 'pg-boss';
import { loadNiches } from '@ro/core';
import { repo, TelegramNotifier, errorText, llmFromEnv, notifierFromEnv, processTelegramDecisions, runDaily, type EnqueuePublish } from '@ro/production';
import { readyFormats } from '@ro/pipeline';
import { ROOT } from '@ro/tts';
import { alert } from '../alerts.js';
import { manualHandler } from './manual.js';
import { PUBLISH, requeueHeld } from './publish.js';

export const DAILY = 'gunluk-uretim';
export const TELEGRAM_POLL = 'telegram-kararlar';

/** Sabah üretim saati (niş saat diliminde). İlk yayın saatinden (12:30) önce onaya zaman kalsın. */
const DAILY_CRON = '0 7 * * *';

export function enqueuePublishWith(boss: PgBoss): EnqueuePublish {
  return async (publicationId, startAfter) => {
    await boss.send(PUBLISH, { publicationId }, { startAfter, singletonKey: publicationId });
  };
}

export async function registerProductionJobs(boss: PgBoss) {
  await boss.createQueue(DAILY);
  await boss.createQueue(TELEGRAM_POLL);

  // Günlük üretim: aynı gün ikinci video üretilmez (run_key), bu yüzden otomatik yeniden deneme kapalı;
  // hata Telegram'a gider, elle yeniden çalıştırılır (npm run uretim).
  boss.work<{ niche: string }>(DAILY, async ([job]) => {
    const niche = loadNiches(join(ROOT, 'niches')).find((n) => n.slug === job!.data.niche);
    if (!niche) throw new Error(`Niche not found: ${job!.data.niche}`);
    let llm: ReturnType<typeof llmFromEnv>;
    try {
      llm = llmFromEnv();
    } catch (e) {
      // Üretime hiç başlanamadı (ör. API anahtarı yok): runDaily'nin kendi uyarısı çalışmaz, burada bildir
      await notifierFromEnv().send(`🛑 ${niche.name}: daily production did not start: ${errorText(e)}`).catch(() => {});
      throw e;
    }
    await runDaily({ niche, llm: llm.make(), llmLabel: llm.label, pool: llm.pool, notifier: notifierFromEnv() });
  });

  // ACTIVE_NICHES (comma separated, set by npm run setup) limits which niches run; empty = all
  const only = (process.env.ACTIVE_NICHES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const active = loadNiches(join(ROOT, 'niches')).filter((n) => readyFormats(n).length && ['pilot', 'growing'].includes(n.status));
  const selected = active.filter((n) => !only.length || only.includes(n.slug));

  // Üretimi hazır ve aktif nişler için her sabah (niş başına ayrı zamanlama anahtarı)
  for (const n of active) {
    if (!selected.includes(n)) {
      await boss.unschedule(DAILY, n.slug); // drop a schedule left from an earlier selection
      continue;
    }
    await boss.schedule(DAILY, DAILY_CRON, { niche: n.slug }, { tz: n.timezone, key: n.slug, retryLimit: 0, expireInSeconds: 3600 });
  }

  // Telafi (8.3): bilgisayar 07:00'de kapalıydıysa, açılınca (11:00'e kadar) bugünün işini hemen başlat.
  // runDaily aynı gün ikinci video üretmez, bu yüzden tekrar tetiklemek zararsızdır.
  for (const n of selected) {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: n.timezone, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    if (hour < 7 || hour >= 11) continue;
    const day = new Intl.DateTimeFormat('sv-SE', { timeZone: n.timezone }).format(new Date());
    if (await repo.contentByRunKey(`${n.slug}:${day}`)) continue;
    await boss.send(DAILY, { niche: n.slug }, { retryLimit: 0, singletonKey: `telafi:${n.slug}:${day}`, expireInSeconds: 3600 });
    await alert(`⏩ ${n.name}: this morning's run was missed, started now.`);
  }

  // Telegram onay butonları: token varsa her dakika
  const notifier = notifierFromEnv();
  if (notifier instanceof TelegramNotifier) {
    const enqueue = enqueuePublishWith(boss);
    const manual = manualHandler(boss);
    boss.work(TELEGRAM_POLL, async () => {
      await processTelegramDecisions(notifier, enqueue, manual, () => requeueHeld(boss));
    });
    await boss.schedule(TELEGRAM_POLL, '* * * * *', {}, { retryLimit: 0, singletonKey: 'telegram' });
  } else {
    await alert('TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID missing: approve from the command line (npm run onay).');
  }
}
