import { z } from 'zod';
import { ScriptSchema, type Script } from '../script.js';
import { estimateSec } from './hikaye-anlatimi.js';

/**
 * Mesajlaşma (ai-cift, şablon couple-chat). Yol haritası Faz 7.2.
 * Kendi tasarımımız mesaj ekranı (WhatsApp/Instagram taklidi yok) + karakter tepki kareleri (kodla çizilmiş 2D).
 * Taslak (havuzda yazılır) → senaryo: süreleri kod hesaplar, seslendirmede gerçek süreyle güncellenir.
 */
export const FORMAT_ID = 'mesajlasma';
export const KIMLER = ['ece', 'mert'] as const;
export const IFADELER = ['mutlu', 'saskin', 'sinirli', 'utanmis', 'goz-devirme', 'gulme'] as const;

const kim = z.enum(KIMLER);
const id = z.string().regex(/^[a-z0-9-]+$/).describe('Kısa sahne kimliği: "kanca", "m2", "tepki1"');

const DraftScene = z.discriminatedUnion('component', [
  z.object({
    component: z.literal('chat-msg'),
    id,
    from: kim,
    /** Ekranda balonda yazan mesaj. Emoji yok (render fontu garanti etmez). */
    text: z.string().min(1).max(90),
    /** Seslendirme (boşsa mesajın kendisi okunur). */
    voiceover: z.string().optional(),
  }),
  z.object({
    component: z.literal('chat-react'),
    id,
    who: kim,
    ifade: z.enum(IFADELER),
    /** İç ses / tepki cümlesi: ekranda düşünce balonunda, karakterin sesiyle okunur. */
    thought: z.string().min(1).max(60),
  }),
]);

export const SohbetDraft = z.object({
  title: z.string(),
  hookType: ScriptSchema.shape.hookType,
  singleIdea: z.string(),
  /** Kimin telefonundan bakıyoruz: onun mesajları sağda. */
  perspective: kim,
  /** Kapak karesindeki başlık (ilk karede ekranda, ≤ 28 karakter). */
  hookTitle: z.string().max(28),
  scenes: z.array(DraftScene).min(5).max(10),
  closing: z.string(),
  caption: z.string().max(2200),
  hashtags: z.array(z.string()).max(5),
});
export type SohbetDraft = z.infer<typeof SohbetDraft>;

/**
 * Sahnenin ekranda kalacağı en kısa süre (sn): izleyici mesajı okuyabilsin (~14 harf/sn + 1,4 sn, en az 2,6 sn; tepki 3,2 sn), tepki oturabilsin.
 * Video zaman çizelgesi de bunu kullanır: sahne = max(ses süresi + nefes, bu süre). Kanca (ilk sahne) hariç.
 */
export function sceneMinSec(component: string, text: string): number {
  if (component === 'chat-react') return 3.2;
  return Math.max(2.6, Math.round((1.4 + text.length / 14) * 10) / 10);
}

const spoken = (sc: SohbetDraft['scenes'][number]) => (sc.component === 'chat-msg' ? (sc.voiceover ?? sc.text) : sc.thought);

/** Taslak → senaryo. Sahne süresi: tahmini konuşma + nefes (kanca ≤ 2,5 sn). */
export function sohbetToScript(d: SohbetDraft): Script {
  let cursor = 0;
  const scenes = d.scenes.map((sc, i) => {
    const voiceover = spoken(sc);
    const shown = sc.component === 'chat-msg' ? sc.text : sc.thought;
    const durationSec = i === 0 ? Math.min(2.5, estimateSec(voiceover, 0.2)) : Math.max(estimateSec(voiceover, 0.5), sceneMinSec(sc.component, shown));
    const base = { id: sc.id, component: sc.component, startSec: Math.round(cursor * 10) / 10, durationSec, voiceover, aiGenerated: false };
    cursor += durationSec;
    if (sc.component === 'chat-msg') {
      // Kanca sahnesi tüm sohbetin ayarlarını taşır (bakış açısı, kapak başlığı)
      const extra = i === 0 ? { perspective: d.perspective, hookTitle: d.hookTitle } : {};
      return { ...base, onScreenText: i === 0 ? d.hookTitle : undefined, props: { from: sc.from, text: sc.text, ...extra } };
    }
    return { ...base, props: { who: sc.who, ifade: sc.ifade, thought: sc.thought } };
  });
  return {
    formatId: FORMAT_ID,
    title: d.title,
    hookType: d.hookType,
    hookText: spoken(d.scenes[0]!),
    singleIdea: d.singleIdea,
    scenes,
    closing: d.closing,
    claims: [],
    caption: d.caption,
    hashtags: d.hashtags,
  } as Script;
}

/** Şemaya sığmayan kurallar (§4.4 ve kanca süresi). Boş dizi = sorun yok. */
export function sohbetIssues(d: SohbetDraft): string[] {
  const issues: string[] = [];
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const first = d.scenes[0]!;
  if (first.component !== 'chat-msg') issues.push('The first scene must be a message (the hook shown on the cover frame)');
  if (words(spoken(first)) > 6) issues.push(`Hook has ${words(spoken(first))} words; at most 6 (2.5 s)`);
  if (!d.scenes.some((s) => s.component === 'chat-react')) issues.push('At least one reaction frame (chat-react) is required');
  const senders = new Set(d.scenes.flatMap((s) => (s.component === 'chat-msg' ? [s.from] : [])));
  if (senders.size < 2) issues.push('Both characters must send messages');
  // §4.4: eşit ağırlık — biri tüm sohbeti taşımasın
  const count = (k: string) => d.scenes.filter((s) => (s.component === 'chat-msg' ? s.from : s.who) === k).length;
  if (Math.abs(count('ece') - count('mert')) > 3) issues.push('Ece and Mert must have equal weight');
  if (/\p{Extended_Pictographic}/u.test(d.scenes.map((s) => (s.component === 'chat-msg' ? s.text : s.thought)).join(' '))) {
    issues.push('Mesajlarda emoji kullanma (render fontu desteklemeyebilir)');
  }
  if (!/yapay zek[aâ]/i.test(d.caption)) issues.push('The last caption line must be: "Seslendirme yapay zekâ ile üretildi."');
  return issues;
}

/** Render'a giren senaryo: ScriptSchema + format kuralları. */
export const MesajlasmaScript = ScriptSchema.superRefine((s, ctx) => {
  if (s.formatId !== FORMAT_ID) ctx.addIssue({ code: 'custom', message: `formatId must be "${FORMAT_ID}"` });
  const total = s.scenes.reduce((t, sc) => t + sc.durationSec, 0);
  if (total < 18 || total > 32) ctx.addIssue({ code: 'custom', message: `Chat format must be 20-30 s, estimated ${total.toFixed(1)} s` });
  if (!s.scenes[0]?.props.perspective) ctx.addIssue({ code: 'custom', message: 'The hook scene has no perspective' });
});
