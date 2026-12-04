import { z } from 'zod';
import { ScriptSchema, type Script } from '../script.js';
import { estimateSec, SahneSchema } from './hikaye-anlatimi.js';

/**
 * Mit mi Gerçek mi (psikoloji, şablon psy-myth), §3.2. Yol haritası Faz 7.1.
 * Akış: mit (kanca) → neden inanılıyor → kanıt (hakemli, DOI) → hüküm damgası (MİT / GERÇEK / YARI GERÇEK) → soru.
 */
export const FORMAT_ID = 'mit-mi-gercek-mi';
export const HUKUMLER = ['MİT', 'GERÇEK', 'YARI GERÇEK'] as const;

const id = z.string().regex(/^[a-z0-9-]+$/);
const voiceover = z.string().min(1);

const DraftScene = z.discriminatedUnion('component', [
  z.object({ component: z.literal('myth-claim'), id, voiceover, sahne: SahneSchema.optional(), myth: z.string().max(60).describe('Ekrandaki mit cümlesi') }),
  z.object({ component: z.literal('myth-why'), id, voiceover, sahne: SahneSchema.optional(), onScreenText: z.string().max(40).optional() }),
  z.object({ component: z.literal('myth-evidence'), id, voiceover, sahne: SahneSchema.optional(), finding: z.string().max(80), source: z.string().max(50).describe('"Yazar ve ark., yıl · dergi"') }),
  z.object({ component: z.literal('myth-verdict'), id, voiceover, sahne: SahneSchema.optional(), verdict: z.enum(HUKUMLER), truth: z.string().max(80) }),
  z.object({ component: z.literal('myth-question'), id, voiceover, sahne: SahneSchema.optional(), onScreenText: z.string().max(40) }),
]);

export const MitDraft = z.object({
  title: z.string(),
  hookType: ScriptSchema.shape.hookType,
  singleIdea: z.string(),
  scenes: z.array(DraftScene).min(4).max(8),
  closing: z.string(),
  claims: z
    .array(z.object({ kind: z.enum(['rivayet', 'hakemli']), text: z.string(), sourceUrl: z.string(), sourceTitle: z.string() }))
    .min(1),
  caption: z.string().max(2200),
  hashtags: z.array(z.string()).max(5),
});
export type MitDraft = z.infer<typeof MitDraft>;

export function mitToScript(d: MitDraft): Script {
  let cursor = 0;
  const myth = d.scenes.find((s) => s.component === 'myth-claim');
  const scenes = d.scenes.map((sc, i) => {
    const durationSec = i === 0 ? Math.min(2.5, estimateSec(sc.voiceover, 0.2)) : estimateSec(sc.voiceover);
    const base = { id: sc.id, component: sc.component, startSec: Math.round(cursor * 10) / 10, durationSec, voiceover: sc.voiceover, aiGenerated: false };
    cursor += durationSec;
    const gorsel = sc.sahne ? { sahne: sc.sahne } : {};
    switch (sc.component) {
      case 'myth-claim':
        return { ...base, onScreenText: sc.myth, props: { myth: sc.myth, ...gorsel } };
      case 'myth-why':
        return { ...base, onScreenText: sc.onScreenText, props: { myth: myth?.myth, ...gorsel } };
      case 'myth-evidence':
        return { ...base, props: { finding: sc.finding, source: sc.source, ...gorsel } };
      case 'myth-verdict':
        return { ...base, props: { verdict: sc.verdict, truth: sc.truth, myth: myth?.myth, ...gorsel } };
      case 'myth-question':
        return { ...base, onScreenText: sc.onScreenText, props: { ...gorsel } };
    }
  });
  return {
    formatId: FORMAT_ID,
    title: d.title,
    hookType: d.hookType,
    hookText: d.scenes[0]?.voiceover ?? '',
    singleIdea: d.singleIdea,
    scenes,
    closing: d.closing,
    claims: d.claims.map(({ text, sourceUrl, sourceTitle }) => ({ text, sourceUrl, sourceTitle })),
    caption: d.caption,
    hashtags: d.hashtags,
  } as Script;
}

export function mitIssues(d: MitDraft): string[] {
  const issues: string[] = [];
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const s = d.scenes;
  if (s[0]?.component !== 'myth-claim') issues.push('The first scene must be myth-claim (myth on the cover frame)');
  if (s[0] && words(s[0].voiceover) > 6) issues.push(`Hook has ${words(s[0].voiceover)} words; at most 6 (2.5 s)`);
  if (!s.some((x) => x.component === 'myth-evidence')) issues.push('The evidence scene (myth-evidence) is missing');
  if (s.filter((x) => x.component === 'myth-verdict').length !== 1) issues.push('Exactly one verdict scene (myth-verdict) is required');
  if (s.at(-1)?.component !== 'myth-question') issues.push('The last scene must be myth-question');
  if (!d.claims.some((c) => c.kind === 'hakemli' && /doi\.org\//.test(c.sourceUrl))) issues.push('A peer-reviewed source must be a doi.org link');
  const total = words(s.map((x) => x.voiceover).join(' '));
  if (total < 50 || total > 85) issues.push(`Voice-over has ${total} words in total; must be 50-85 (20-30 s)`);
  if (!/yapay zek[aâ]/i.test(d.caption)) issues.push('The last caption line must be: "Seslendirme yapay zekâ ile üretildi."');
  return issues;
}

export const MitScript = ScriptSchema.superRefine((s, ctx) => {
  if (s.formatId !== FORMAT_ID) ctx.addIssue({ code: 'custom', message: `formatId must be "${FORMAT_ID}"` });
  const total = s.scenes.reduce((t, sc) => t + sc.durationSec, 0);
  if (total < 20 || total > 32) ctx.addIssue({ code: 'custom', message: `Myth or Fact must be 20-30 s, estimated ${total.toFixed(1)} s` });
});
