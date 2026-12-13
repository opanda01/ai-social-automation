import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { assertTransition, type Niche } from '@ro/core';
import { db } from '@ro/db';
import type { LLMProvider } from '@ro/llm';
import { EXPLAINER_ID, formatDefinition, generateExplainer, generatePuzzleScript, generateStory, generateTopics, reviewExplainer, reviewStory, runChecks, scriptChecks, verifyClaims, type CheckResult, type GeneratedPuzzleScript } from '@ro/pipeline';
import { ScriptSchema, type Script } from '@ro/pipeline/script';
import { ThemeNameSchema } from '@ro/pipeline/themes';
import { ROOT, normalizeVideoLoudness, voiceScript } from '@ro/tts';
import type { Notifier } from './notify.js';
import { localDate, pickFormat } from './plan.js';
import { probeVideo } from './probe.js';
import { renderScript } from './render.js';
import * as repo from './repo.js';
import { silentScript } from './silent.js';
import { voicePlan } from './voice-plan.js';
import { errorText } from './errors.js';
import { maxSimilarity } from './similarity.js';

/** Konu stoğu bunun altına inince uyarı gönderilir. */
const LOW_STOCK = 3;

export interface DailyOptions {
  niche: Niche;
  /** Havuz modunda gerekmez. */
  llm?: LLMProvider;
  /** LLM_MODU=havuz: senaryo LLM yerine havuzdan (Faz 5). */
  pool?: boolean;
  /** "sahte" ise rapora ve bildirime yazılır. */
  llmLabel: string;
  notifier: Notifier;
  ttsProvider?: string;
  /** Test/elle çalıştırma için gün (varsayılan: bugün, niş saat diliminde). */
  now?: Date;
  /** Kaynak doğrulama ağa çıkar; CI/çevrimdışı kapatılabilir. */
  verifySources?: boolean;
  log?: (msg: string) => void;
}

export type DailyResult =
  | { status: 'mevcut'; contentId: string; state: string }
  | { status: 'konu-yok' }
  | { status: 'onaya-gonderildi'; contentId: string; variantId: string; checksOk: boolean; dir: string };

/**
 * §10.2 günlük üretim (tek niş, tek gün):
 * konu → format → senaryo → kontrol (Haiku + kaynak) → ses → render → otomatik kontrol → onaya gönder.
 * Aynı gün yeniden çalıştırılırsa: içerik zaten ilerlemişse hiçbir şey yapmaz; başarısızsa aynı kaydı yeniden dener.
 * Yayın burada yapılmaz; yalnızca onaydan sonra (approval.ts).
 */
export async function runDaily(o: DailyOptions): Promise<DailyResult> {
  const log = o.log ?? console.log;
  const { niche } = o;
  const now = o.now ?? new Date();
  const today = localDate(now, niche.timezone);
  const nicheId = (await repo.syncNiches([niche])).get(niche.slug)!;

  // Erken üretilmiş videolar ileri tarihli anahtarları doldurur. Anahtar bugün yayınlanan ya da bekleyen bir videoyla doluysa dur;
  // daha önce yayınlanmış ya da reddedilmişse sıradaki boş güne üret.
  let day = today;
  let runKey = `${niche.slug}:${day}`;
  let existing = await repo.contentByRunKey(runKey);
  for (let i = 0; i < 60 && existing && existing.state !== 'failed' && existing.state !== 'draft'; i++) {
    const used = existing.state === 'rejected' || (existing.state === 'published' && (await repo.lastPublishedDay(existing.id, niche.timezone)) !== today);
    if (!used) {
      log(`${runKey}: today's video already exists (state: ${existing.state}); nothing new produced.`);
      return { status: 'mevcut', contentId: existing.id, state: existing.state };
    }
    day = new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    runKey = `${niche.slug}:${day}`;
    existing = await repo.contentByRunKey(runKey);
  }

  // 2'nin ön bilgisi: bugün tercih edilen format (dün kullanılanı tekrar etme). Havuz bu formatı önce dener.
  const lastFormatId = await repo.lastFormat(nicheId, runKey);
  const preferred = pickFormat(niche, lastFormatId);

  // Kodla üretilen format (bulmacalar): LLM ve havuz yok. Tohum günün anahtarından → yeniden denemede aynı bulmacalar.
  let generated: GeneratedPuzzleScript | null = null;
  if (formatDefinition(preferred.formatId).code) {
    generated = generatePuzzleScript(preferred.formatId, seedOf(runKey), await repo.seenPuzzles(nicheId, existing?.id ?? null), niche.language);
  }
  const llmLabel = generated ? 'code (puzzle generator)' : o.llmLabel;

  // 1. Konu (yeniden denemede aynı konu). Havuz modunda konu = hazır senaryosu olan konu.
  let idea: repo.Idea | null = existing ? { id: existing.idea_id, title: existing.idea_title } : null;
  let poolScript: unknown = o.pool && existing ? await repo.ideaScript(existing.idea_id) : null;
  if (!idea) {
    const client = await db().connect();
    try {
      if (generated) {
        idea = await repo.generatedIdea(nicheId, generated.script.title, client);
      } else if (o.pool) {
        const p = await repo.takePoolIdea(nicheId, preferred.formatId, client);
        if (p) [idea, poolScript] = [{ id: p.id, title: p.title }, p.script];
      } else {
        // The user's own niche never runs out: new topics are written when the list is low
        if (preferred.formatId === EXPLAINER_ID && o.llm && (await repo.ideaStock(nicheId)) < LOW_STOCK) {
          try {
            const { topics } = await generateTopics(o.llm, niche, (await repo.listIdeas(nicheId)).map((i) => i.title));
            for (const t of topics) await repo.addIdea(nicheId, t, 'llm', client);
          } catch (e) {
            // Remaining topics can still be used; with none left the usual warning follows
            await o.notifier.send(`⚠️ ${niche.name}: could not write new topics: ${errorText(e)}`);
          }
        }
        idea = await repo.takeIdea(nicheId, client);
      }
    } finally {
      client.release();
    }
  }
  if (!idea) {
    await o.notifier.send(
      o.pool
        ? `⚠️ ${niche.name}: the script pool is empty; no video today. Add scripts: npm run havuz -- --nis ${niche.slug} --ekle niches/senaryolar/${niche.slug}`
        : `⚠️ ${niche.name}: no unused topics left; no video today. Add one: npm run konu -- --nis ${niche.slug} --ekle "..."`,
    );
    return { status: 'konu-yok' };
  }
  if (generated) {
    // stok yok: her gün yeni bulmaca üretilir
  } else if (o.pool) {
    const ps = await repo.poolStock(nicheId);
    if (ps.total < LOW_STOCK) await o.notifier.send(`ℹ️ ${niche.name}: ${ps.total} scripts left in the pool. Time to write more.`);
  } else {
    const stock = await repo.ideaStock(nicheId);
    if (stock < LOW_STOCK) await o.notifier.send(`ℹ️ ${niche.name}: topic stock is low (${stock} left).`);
  }
  log(`${runKey}: topic "${idea.title}"${generated ? ' (code generator)' : o.pool ? ' (pool)' : ''}`);

  let contentId = existing?.id ?? null;
  try {
    // 2-3. Format ve senaryo
    let format: { formatId: string; note?: string };
    let story: { script: Script; costUsd: number; attempts: number; promptVersion: string; model: string };
    let review: { costUsd: number; data: { issues: { severity: string; sceneId: string; text: string }[] } };
    if (generated) {
      // Bulmacalar çözücüden geçti (tek çözüm); metinler hazır kalıplardan. Kırmızı çizgi: kalıplarda oran/IQ iddiası yok.
      format = preferred;
      story = { script: ScriptSchema.parse(generated.script), costUsd: 0, attempts: 1, promptVersion: `kod:${preferred.formatId}@1`, model: 'code (puzzle generator)' };
      review = { costUsd: 0, data: { issues: [] } };
    } else if (o.pool) {
      // Havuz: senaryo eklenirken doğrulandı; burada şemayla bir kez daha okunur. Kırmızı çizgi kontrolü yazımda yapıldı.
      if (!poolScript) throw new Error(`No pool script for topic "${idea.title}"`);
      const script = ScriptSchema.parse(poolScript);
      // Tercih edilen format havuzda yoksa başka formattan alınır; dünküyle aynı olursa editöre not düşülür
      const note =
        script.formatId === preferred.formatId
          ? preferred.note
          : script.formatId === lastFormatId
            ? `No "${preferred.formatId}" script in the pool; same format as yesterday (${script.formatId})`
            : undefined;
      format = { formatId: script.formatId, note };
      story = { script, costUsd: 0, attempts: 1, promptVersion: 'havuz', model: 'havuz (Claude Code)' };
      review = { costUsd: 0, data: { issues: [] } };
    } else {
      if (!o.llm) throw new Error('No LLM (set ANTHROPIC_API_KEY or LLM_MODU=sahte, unless LLM_MODU=havuz)');
      format = preferred;
      const explainer = format.formatId === EXPLAINER_ID;
      story = explainer ? await generateExplainer(o.llm, { niche, topic: idea.title }) : await generateStory(o.llm, { niche, topic: idea.title });
      review = explainer ? await reviewExplainer(o.llm, niche, story.script) : await reviewStory(o.llm, niche, story.script);
    }
    if (format.note) log(`  not: ${format.note}`);
    const sources = o.verifySources === false ? [] : await verifyClaims(story.script);
    const llmCost = story.costUsd + review.costUsd;
    log(`  senaryo: "${story.script.title}" (${story.attempts}. deneme, ${llmCost.toFixed(4)} USD)`);

    if (niche.brand.theme) story.script = { ...story.script, theme: ThemeNameSchema.parse(niche.brand.theme) };

    const fields = { formatId: format.formatId, hookType: story.script.hookType, promptVersion: story.promptVersion, script: story.script, costUsd: llmCost };
    if (contentId) await repo.resetContent(contentId, fields);
    else contentId = await repo.createContent({ ideaId: idea.id, runKey, ...fields });
    await repo.costEvent(nicheId, contentId, 'llm', llmCost, { model: story.model, attempts: story.attempts, label: llmLabel });

    // Video klasörü: out/<niş>/<gün>-<başlık>/
    const dir = join(ROOT, 'out', niche.slug, `${day}-${slugify(story.script.title)}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'senaryo.json'), JSON.stringify(story.script, null, 2) + '\n');

    // 4. Ses ve render. Sessiz günlerde seslendirme yok (yalnızca müzik ve efekt); bkz. voice-plan.ts
    let voiced: { script: Script; issues: string[] };
    let ttsId = 'sessiz';
    const plan = voicePlan(niche.voice, day, o.ttsProvider);
    if (plan.warning) await o.notifier.send(`⚠️ ${niche.name}: ${plan.warning}`);
    if (!plan.provider) {
      voiced = { script: silentScript(story.script), issues: [] };
    } else {
      const tts = plan.provider;
      ttsId = tts.id;
      voiced = await voiceScript({ script: story.script, niche: niche.slug, slug: relative(join(ROOT, 'out', niche.slug), dir), provider: tts, musicFile: formatDefinition(format.formatId).music });
    }
    writeFileSync(join(dir, 'sesli.json'), JSON.stringify(voiced.script, null, 2) + '\n');
    log(`  voice: ${voiced.script.scenes.reduce((t, s) => t + s.durationSec, 0).toFixed(1)} s (${ttsId})`);

    const videoPath = join(dir, 'video.mp4');
    const rawPath = join(dir, 'video.ham.mp4');
    let lastPct = -1;
    await renderScript(voiced.script, rawPath, join(dir, 'kapak.png'), (p) => {
      const pct = Math.floor(p * 4) * 25;
      if (pct !== lastPct) log(`  render %${(lastPct = pct)}`);
    });
    // Toplam ses seviyesi −14 LUFS (§2.1); ham render silinir
    const loud = await normalizeVideoLoudness(rawPath, videoPath);
    rmSync(rawPath, { force: true });
    log(`  ses seviyesi: ${loud.before.toFixed(1)} → ${loud.after.toFixed(1)} LUFS`);
    assertTransition('draft', 'rendered');
    await repo.setState(contentId, 'rendered', { script: voiced.script });

    // 5. Otomatik kontrol (§2.1 teknik + benzerlik + kaynak + kırmızı çizgi + ses lisansı)
    const probe = await probeVideo(videoPath);
    const sim = maxSimilarity(`${voiced.script.title} ${voiced.script.singleIdea}`, await repo.recentTexts(nicheId, contentId));
    const checks: CheckResult[] = [
      ...runChecks(probe, sim.score),
      ...scriptChecks(voiced.script),
      ...sources.map((s) => ({ name: s.name, ok: s.ok, detail: s.detail })),
      ...review.data.issues.map((i) => ({ name: `red line [${i.sceneId}]`, ok: i.severity !== 'engel', detail: i.text })),
      ...voiced.issues.map((i) => ({ name: 'seslendirme', ok: false, detail: i })),
      { name: 'voice license', ok: voiced.script.voice!.publishable, detail: voiced.script.voice!.license },
    ];
    const checksOk = checks.every((c) => c.ok);
    assertTransition('rendered', 'checked');
    await repo.setState(contentId, 'checked');
    const report = { runKey, idea: idea.title, format, llm: llmLabel, costUsd: llmCost, probe, similarTo: sim.match, checks };
    writeFileSync(join(dir, 'rapor.json'), JSON.stringify(report, null, 2) + '\n');

    const caption = `${voiced.script.caption}\n\n${voiced.script.hashtags.join(' ')}`.trim();
    const variantId = await repo.createVariant({
      contentId,
      videoKey: `yerel:${relative(ROOT, videoPath).replaceAll('\\', '/')}`,
      localPath: videoPath,
      caption,
      durationSec: probe.durationSec,
      width: probe.width,
      height: probe.height,
      aiLabel: niche.aiLabelDefault,
      checks: { ok: checksOk, items: checks },
      costUsd: llmCost,
    });

    // Bulmacalar kullanıldı: bir daha üretilmesin (video onaya gidecek kadar ilerledi)
    if (generated) await repo.markPuzzlesSeen(nicheId, generated.hashes, contentId);

    // 6. Onaya gönder
    const sent = await o.notifier.sendReview({ variantId, videoPath, summary: reviewSummary(niche, voiced.script, checks, llmLabel, format.note, probe.durationSec) });
    await repo.setReviewMessage(variantId, sent.messageId);
    log(`  sent for approval (${o.notifier.kind}) · checks: ${checksOk ? 'all passed' : 'needs fixes'}`);
    return { status: 'onaya-gonderildi', contentId, variantId, checksOk, dir };
  } catch (e) {
    // 8. Hata: uyar, yayın yapma. İçerik "failed" olur; iş yeniden çalışınca aynı kayıt yeniden denenir.
    const msg = errorText(e);
    if (contentId) await repo.setState(contentId, 'failed', { error: msg.slice(0, 2000) }).catch(() => {});
    else await db().query(`UPDATE idea SET status='new', used_at=NULL WHERE id=$1`, [idea.id]).catch(() => {}); // konu boşa harcanmasın
    await o.notifier.send(`🛑 ${niche.name} (${runKey}) production error: ${msg.slice(0, 500)}`).catch(() => {});
    throw e;
  }
}

export function reviewSummary(niche: Niche, s: Script, checks: CheckResult[], llmLabel: string, formatNote?: string, videoSec?: number): string {
  const failed = checks.filter((c) => !c.ok);
  // Gerçek video süresi (ölçülen); yoksa sahne toplamı. Kodla üretilen formatlarda sahne toplamı sayımı içermez.
  const dur = videoSec ?? s.scenes.reduce((t, sc) => t + sc.durationSec, 0);
  return [
    `🎬 ${niche.name} · ${s.title}`,
    `Kanca: ${s.hookText}`,
    `Length ${dur.toFixed(1)} s · script: ${llmLabel}`,
    failed.length ? `⚠️ Needs fixes:\n${failed.map((c) => `• ${c.name}: ${c.detail}`).join('\n')}` : '✓ All automatic checks passed',
    formatNote ? `ℹ️ ${formatNote}` : '',
    '',
    'Checklist: different from your other accounts · adds something new · sources are right · no diagnosis or treatment advice · AI label on',
  ]
    .filter((l) => l !== '')
    .join('\n');
}

/** Günün anahtarından sabit tohum (aynı gün yeniden çalışınca aynı bulmacalar). */
function seedOf(key: string): number {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

function slugify(s: string) {
  const map: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
  return s
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (c) => map[c] ?? c)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
}
