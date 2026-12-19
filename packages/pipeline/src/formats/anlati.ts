import { z } from 'zod';
import { ScriptSchema, type Script } from '../script.js';
import { estimateSec, SahneSchema } from './hikaye-anlatimi.js';

/**
 * Narration (template Anlati): every sentence gets one drawn scene, one or two big words at a time as the caption,
 * a slow camera, hard cuts. The scenes use the same drawing recipes as the story format (`sahne`).
 * Flow: cover sentence on the first scene, 5-9 sentence scenes, a closing sentence.
 */
export const FORMAT_ID = 'anlati';

const id = z.string().regex(/^[a-z0-9-]+$/);

const DraftScene = z.object({
  id,
  voiceover: z.string().min(1).describe('One sentence'),
  /** What is drawn for this sentence (objects, optional camera and plans). */
  scene: SahneSchema,
});

export const AnlatiDraft = z.object({
  title: z.string(),
  hookType: ScriptSchema.shape.hookType,
  singleIdea: z.string(),
  /** The sentence written on top of the first scene (the cover). */
  intro: z.string().min(1).max(60),
  scenes: z.array(DraftScene).min(5).max(9),
  closing: z.string(),
  caption: z.string().max(2200),
  hashtags: z.array(z.string()).max(5),
});
export type AnlatiDraft = z.infer<typeof AnlatiDraft>;

export function anlatiToScript(d: AnlatiDraft): Script {
  let cursor = 0;
  const scenes = d.scenes.map((sc, i) => {
    const durationSec = i === 0 ? Math.min(2.5, estimateSec(sc.voiceover, 0.2)) : estimateSec(sc.voiceover);
    const out = {
      id: sc.id,
      component: 'tell-scene',
      startSec: Math.round(cursor * 10) / 10,
      durationSec,
      voiceover: sc.voiceover,
      ...(i === 0 ? { onScreenText: d.intro } : {}),
      props: { sahne: sc.scene },
      aiGenerated: false,
    };
    cursor += durationSec;
    return out;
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

export function anlatiIssues(d: AnlatiDraft): string[] {
  const issues: string[] = [];
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const s = d.scenes;
  if (s[0] && words(s[0].voiceover) > 6) issues.push(`The first sentence has ${words(s[0].voiceover)} words; at most 6 (2.5 s)`);
  s.forEach((x, i) => {
    if (words(x.voiceover) > 18) issues.push(`Sentence ${i + 1} has ${words(x.voiceover)} words; at most 18 (one picture per sentence)`);
  });
  const ids = s.map((x) => x.id);
  if (new Set(ids).size !== ids.length) issues.push('Scene ids must be different from each other');
  const total = words(s.map((x) => x.voiceover).join(' '));
  if (total < 45 || total > 100) issues.push(`Voice-over has ${total} words in total; must be 45-100 (20-38 s)`);
  if (!/yapay zek[aâ]|\bAI\b|artificial/i.test(d.caption)) issues.push('The caption must say the voice is AI-made (e.g. "Voice made with AI.")');
  return issues;
}

export const AnlatiScript = ScriptSchema.superRefine((s, ctx) => {
  if (s.formatId !== FORMAT_ID) ctx.addIssue({ code: 'custom', message: `formatId must be "${FORMAT_ID}"` });
  for (const sc of s.scenes) {
    if (!SahneSchema.safeParse((sc.props as { sahne?: unknown }).sahne).success) ctx.addIssue({ code: 'custom', message: `${sc.id}: every scene needs a valid "sahne" drawing` });
  }
});
