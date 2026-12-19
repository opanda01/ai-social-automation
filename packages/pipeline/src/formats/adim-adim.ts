import { z } from 'zod';
import { ScriptSchema, type Script } from '../script.js';
import { estimateSec } from './hikaye-anlatimi.js';

/**
 * Step by step (template AdimAdim). Any topic that explains a task in 3-5 numbered steps.
 * Flow: hook, 3-5 step cards (title up to 6 words, short text, optional small warning), one "most common mistake" card, save/ask close.
 * A source label can sit on a card; every card that contains a number (price, time) must have one.
 */
export const FORMAT_ID = 'adim-adim';

const id = z.string().regex(/^[a-z0-9-]+$/);
const voiceover = z.string().min(1);
const source = z.string().max(40).optional().describe('Source label on the card: a domain such as "example.org" or an institution name');
const drawing = z.string().max(20).optional().describe('Name of a built-in drawing (see DRAWINGS); chosen from the card text when missing');

const DraftScene = z.discriminatedUnion('component', [
  z.object({ component: z.literal('step-hook'), id, voiceover, onScreenText: z.string().max(40).describe('Cover title') }),
  z.object({
    component: z.literal('step-card'),
    id,
    voiceover,
    title: z.string().max(40).describe('Up to 6 words'),
    text: z.string().max(90),
    warning: z.string().max(40).optional().describe('Small warning label'),
    source,
    drawing,
  }),
  z.object({ component: z.literal('step-mistake'), id, voiceover, title: z.string().max(40), text: z.string().max(90), source, drawing }),
  z.object({ component: z.literal('step-close'), id, voiceover, onScreenText: z.string().max(40) }),
]);

export const AdimDraft = z.object({
  title: z.string(),
  hookType: ScriptSchema.shape.hookType,
  singleIdea: z.string(),
  scenes: z.array(DraftScene).min(6).max(9),
  closing: z.string(),
  claims: z
    .array(z.object({ kind: z.enum(['official', 'hearsay', 'resmi', 'rivayet']), text: z.string(), sourceUrl: z.string(), sourceTitle: z.string() }))
    .min(1),
  caption: z.string().max(2200),
  hashtags: z.array(z.string()).max(5),
});
export type AdimDraft = z.infer<typeof AdimDraft>;

export function adimToScript(d: AdimDraft): Script {
  let cursor = 0;
  let no = 0;
  const scenes = d.scenes.map((sc, i) => {
    const durationSec = i === 0 ? Math.min(2.5, estimateSec(sc.voiceover, 0.2)) : estimateSec(sc.voiceover);
    const base = { id: sc.id, component: sc.component, startSec: Math.round(cursor * 10) / 10, durationSec, voiceover: sc.voiceover, aiGenerated: false };
    cursor += durationSec;
    switch (sc.component) {
      case 'step-hook':
      case 'step-close':
        return { ...base, onScreenText: sc.onScreenText, props: {} };
      case 'step-card':
        return { ...base, props: { no: ++no, title: sc.title, text: sc.text, ...(sc.warning ? { warning: sc.warning } : {}), ...(sc.source ? { source: sc.source } : {}), ...(sc.drawing ? { drawing: sc.drawing } : {}) } };
      case 'step-mistake':
        return { ...base, props: { title: sc.title, text: sc.text, ...(sc.source ? { source: sc.source } : {}), ...(sc.drawing ? { drawing: sc.drawing } : {}) } };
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

export function adimIssues(d: AdimDraft): string[] {
  const issues: string[] = [];
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const s = d.scenes;
  if (s[0]?.component !== 'step-hook') issues.push('The first scene must be step-hook (the hook)');
  if (s[0] && words(s[0].voiceover) > 6) issues.push(`Hook has ${words(s[0].voiceover)} words; at most 6 (2.5 s)`);
  const cards = s.filter((x) => x.component === 'step-card');
  if (cards.length < 3 || cards.length > 5) issues.push(`${cards.length} step cards; must be 3-5`);
  if (s.filter((x) => x.component === 'step-mistake').length !== 1) issues.push('Exactly one "most common mistake" card (step-mistake) is required');
  if (s.at(-1)?.component !== 'step-close') issues.push('The last scene must be step-close (save/ask close)');
  if (s.at(-2)?.component !== 'step-mistake') issues.push('The "most common mistake" card must come right before the close');
  for (const x of s) {
    if (x.component !== 'step-card' && x.component !== 'step-mistake') continue;
    if (words(x.title) > 6) issues.push(`Title "${x.title}" has ${words(x.title)} words; at most 6`);
    const text = [x.title, x.text, x.component === 'step-card' ? x.warning : ''].join(' ');
    if (/\d/.test(text) && !x.source) issues.push(`Card "${x.title}" has a number but no source label`);
  }
  if (!d.claims.some((c) => (c.kind === 'official' || c.kind === 'resmi') && /^https:\/\//.test(c.sourceUrl))) issues.push('At least one official claim with an https source is required');
  const total = words(s.map((x) => x.voiceover).join(' '));
  if (total < 55 || total > 100) issues.push(`Voice-over has ${total} words in total; must be 55-100 (22-35 s)`);
  if (!/yapay zek[aâ]|\bAI\b|artificial/i.test(d.caption)) issues.push('The caption must say the voice is AI-made (e.g. "Voice made with AI.")');
  return issues;
}

export const AdimScript = ScriptSchema.superRefine((s, ctx) => {
  if (s.formatId !== FORMAT_ID) ctx.addIssue({ code: 'custom', message: `formatId must be "${FORMAT_ID}"` });
  const total = s.scenes.reduce((t, sc) => t + sc.durationSec, 0);
  if (total < 20 || total > 40) ctx.addIssue({ code: 'custom', message: `Step by step must be 22-35 s, estimated ${total.toFixed(1)} s` });
});
