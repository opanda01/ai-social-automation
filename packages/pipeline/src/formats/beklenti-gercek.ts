import { z } from 'zod';
import { ScriptSchema, type Script } from '../script.js';
import { estimateSec } from './hikaye-anlatimi.js';

/**
 * Expectation vs reality (template BeklentiGercek). Any topic: pairs of "what we expected / what happened", funny or instructive.
 * Flow: hook, 3-4 EXPECTATION / REALITY card pairs (hard cut; a small sound when reality lands), punchline.
 * Visuals: one big emoji and a short text; no photographs. Emoji need an emoji font on the rendering machine
 * (Windows and macOS have one; on Linux install e.g. fonts-noto-color-emoji).
 */
export const FORMAT_ID = 'beklenti-gercek';

const id = z.string().regex(/^[a-z0-9-]+$/);
const voiceover = z.string().min(1);
/** Card face: one emoji and a short text. */
const Face = z.object({ emoji: z.string().min(1).max(8), text: z.string().min(1).max(44) });

const DraftScene = z.discriminatedUnion('component', [
  z.object({ component: z.literal('bg-hook'), id, voiceover, onScreenText: z.string().max(40).describe('Cover title') }),
  z.object({ component: z.literal('bg-pair'), id, voiceover, heading: z.string().max(28).optional().describe('Topic of the pair: "First groceries"'), expectation: Face, reality: Face }),
  z.object({ component: z.literal('bg-punch'), id, voiceover, onScreenText: z.string().max(50) }),
]);

export const BeklentiDraft = z.object({
  title: z.string(),
  hookType: ScriptSchema.shape.hookType,
  singleIdea: z.string(),
  scenes: z.array(DraftScene).min(4).max(6),
  closing: z.string(),
  caption: z.string().max(2200),
  hashtags: z.array(z.string()).max(5),
});
export type BeklentiDraft = z.infer<typeof BeklentiDraft>;

export function beklentiToScript(d: BeklentiDraft): Script {
  let cursor = 0;
  const scenes = d.scenes.map((sc, i) => {
    const durationSec = i === 0 ? Math.min(2.5, estimateSec(sc.voiceover, 0.2)) : Math.max(sc.component === 'bg-pair' ? 5.2 : sc.component === 'bg-punch' ? 4 : 0, estimateSec(sc.voiceover));
    const base = { id: sc.id, component: sc.component, startSec: Math.round(cursor * 10) / 10, durationSec, voiceover: sc.voiceover, aiGenerated: false };
    cursor += durationSec;
    if (sc.component === 'bg-pair') return { ...base, props: { ...(sc.heading ? { heading: sc.heading } : {}), expectation: sc.expectation, reality: sc.reality } };
    return { ...base, onScreenText: sc.onScreenText, props: {} };
  });
  return {
    formatId: FORMAT_ID,
    title: d.title,
    hookType: d.hookType,
    hookText: d.scenes[0]?.voiceover ?? '',
    singleIdea: d.singleIdea,
    scenes,
    closing: d.closing,
    claims: [],
    caption: d.caption,
    hashtags: d.hashtags,
  } as Script;
}

export function beklentiIssues(d: BeklentiDraft): string[] {
  const issues: string[] = [];
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const s = d.scenes;
  if (s[0]?.component !== 'bg-hook') issues.push('The first scene must be bg-hook (the hook)');
  if (s[0] && words(s[0].voiceover) > 6) issues.push(`Hook has ${words(s[0].voiceover)} words; at most 6 (2.5 s)`);
  const pairs = s.filter((x) => x.component === 'bg-pair').length;
  if (pairs < 3 || pairs > 4) issues.push(`${pairs} expectation/reality pairs; must be 3-4 (so the video does not drop under 20 s)`);
  if (s.at(-1)?.component !== 'bg-punch') issues.push('The last scene must be bg-punch (the punchline)');
  if (s.slice(1, -1).some((x) => x.component !== 'bg-pair')) issues.push('Only bg-pair scenes may sit between the hook and the punchline');
  const total = words(s.map((x) => x.voiceover).join(' '));
  if (total < 40 || total > 80) issues.push(`Voice-over has ${total} words in total; must be 40-80 (20-30 s)`);
  if (!/yapay zek[aâ]|\bAI\b|artificial/i.test(d.caption)) issues.push('The caption must say the voice is AI-made (e.g. "Voice made with AI.")');
  return issues;
}

export const BeklentiScript = ScriptSchema.superRefine((s, ctx) => {
  if (s.formatId !== FORMAT_ID) ctx.addIssue({ code: 'custom', message: `formatId must be "${FORMAT_ID}"` });
  const total = s.scenes.reduce((t, sc) => t + sc.durationSec, 0);
  if (total < 20 || total > 34) ctx.addIssue({ code: 'custom', message: `Expectation vs reality must be 20-30 s, estimated ${total.toFixed(1)} s` });
});
