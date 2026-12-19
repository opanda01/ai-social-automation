import { z } from 'zod';
import { ScriptSchema, type Script } from '../script.js';
import { estimateSec } from './hikaye-anlatimi.js';

/**
 * Couple dialog (template CiftAnlati): the two drawn characters (Ece and Mert) talk to each other, one line per scene.
 * The speaker is lit and moves their mouth with the words; the other listens. An angry line ("sitem") shakes and pushes in.
 */
export const FORMAT_ID = 'cift-anlati';
export const SPEAKERS = ['ece', 'mert'] as const;
export const EXPRESSIONS = ['mutlu', 'saskin', 'sinirli', 'utanmis', 'goz-devirme', 'gulme'] as const;

const Line = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  who: z.enum(SPEAKERS),
  text: z.string().min(1).describe('What they say, one or two short sentences'),
  expression: z.enum(EXPRESSIONS).default('mutlu'),
  /** An angry, reproachful line: the text shakes and the camera pushes in. */
  reproach: z.boolean().default(false),
});

export const CiftAnlatiDraft = z.object({
  title: z.string(),
  hookType: ScriptSchema.shape.hookType,
  singleIdea: z.string(),
  lines: z.array(Line).min(6).max(10),
  closing: z.string(),
  caption: z.string().max(2200),
  hashtags: z.array(z.string()).max(5),
});
export type CiftAnlatiDraft = z.infer<typeof CiftAnlatiDraft>;

export function ciftAnlatiToScript(d: CiftAnlatiDraft, lang: 'tr' | 'en' = 'tr'): Script {
  let cursor = 0;
  const scenes = d.lines.map((l, i) => {
    const durationSec = i === 0 ? Math.min(2.5, estimateSec(l.text, 0.2)) : estimateSec(l.text);
    const out = {
      id: l.id,
      component: 'pair-line',
      startSec: Math.round(cursor * 10) / 10,
      durationSec,
      voiceover: l.text,
      props: { who: l.who, expression: l.expression, reproach: l.reproach },
      aiGenerated: false,
    };
    cursor += durationSec;
    return out;
  });
  return {
    formatId: FORMAT_ID,
    lang,
    title: d.title,
    hookType: d.hookType,
    hookText: d.lines[0]?.text ?? '',
    singleIdea: d.singleIdea,
    scenes,
    closing: d.closing,
    claims: [],
    caption: d.caption,
    hashtags: d.hashtags,
  } as Script;
}

export function ciftAnlatiIssues(d: CiftAnlatiDraft): string[] {
  const issues: string[] = [];
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const l = d.lines;
  if (l[0] && words(l[0].text) > 6) issues.push(`The first line has ${words(l[0].text)} words; at most 6 (2.5 s)`);
  l.forEach((x, i) => {
    if (words(x.text) > 16) issues.push(`Line ${i + 1} has ${words(x.text)} words; at most 16`);
  });
  if (new Set(l.map((x) => x.who)).size < 2) issues.push('Both characters must speak');
  if (new Set(l.map((x) => x.id)).size !== l.length) issues.push('Line ids must be different from each other');
  if (l.filter((x) => x.reproach).length > 2) issues.push('At most 2 reproach lines: shaking text loses its effect when repeated');
  const total = words(l.map((x) => x.text).join(' '));
  if (total < 45 || total > 100) issues.push(`Dialog has ${total} words in total; must be 45-100 (20-38 s)`);
  if (!/yapay zek[aâ]|\bAI\b|artificial/i.test(d.caption)) issues.push('The caption must say the voices and characters are AI-made (e.g. "Voices made with AI.")');
  return issues;
}

export const CiftAnlatiScript = ScriptSchema.superRefine((s, ctx) => {
  if (s.formatId !== FORMAT_ID) ctx.addIssue({ code: 'custom', message: `formatId must be "${FORMAT_ID}"` });
  for (const sc of s.scenes) {
    const r = Line.pick({ who: true, expression: true, reproach: true }).safeParse(sc.props);
    if (sc.component !== 'pair-line' || !r.success) ctx.addIssue({ code: 'custom', message: `${sc.id}: every scene must be a "pair-line" with who, expression and reproach` });
  }
});
