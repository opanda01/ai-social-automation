import { z } from 'zod';
import { ScriptSchema, type Script } from '../script.js';
import { HikayeDraft, STORY_COMPONENTS, draftToScript, sceneProps, type StoryComponent } from './hikaye-anlatimi.js';

/**
 * Explainer: a short video about any topic (the user's own niche). Same scene components and template as the
 * story format, without the psychology rules: sources are optional and checked only when given.
 */
export const EXPLAINER_ID = 'anlatim';

export const ExplainerScript = ScriptSchema.superRefine((s, ctx) => {
  if (s.formatId !== EXPLAINER_ID) ctx.addIssue({ code: 'custom', message: `formatId must be "${EXPLAINER_ID}", got "${s.formatId}"` });
  for (const sc of s.scenes) {
    if (!(STORY_COMPONENTS as readonly string[]).includes(sc.component)) {
      ctx.addIssue({ code: 'custom', message: `${sc.id}: unknown component "${sc.component}"` });
      continue;
    }
    const r = sceneProps(sc.component as StoryComponent).safeParse(sc.props);
    if (!r.success) ctx.addIssue({ code: 'custom', message: `${sc.id}: ${r.error.issues.map((x) => `${x.path.join('.')} ${x.message}`).join('; ')}` });
  }
  if (s.scenes[0]?.component !== 'story-cover') ctx.addIssue({ code: 'custom', message: 'The first scene must be story-cover' });
  if (s.scenes.at(-1)?.component !== 'story-question') ctx.addIssue({ code: 'custom', message: 'The last scene must be story-question' });
});

export const ExplainerDraft = HikayeDraft.extend({
  claims: z
    .array(
      z.object({
        kind: z.enum(['rivayet', 'hakemli']),
        text: z.string().describe('The supported statement'),
        sourceUrl: z.string().describe('A page that really exists'),
        sourceTitle: z.string(),
      }),
    )
    .max(5),
});
export type ExplainerDraft = z.infer<typeof ExplainerDraft>;

export function explainerToScript(d: ExplainerDraft, lang: 'tr' | 'en'): Script {
  const script = draftToScript(d);
  const label = lang === 'tr' ? 'AKILDA KALSIN' : 'KEY POINT';
  return {
    ...script,
    formatId: EXPLAINER_ID,
    lang,
    scenes: script.scenes.map((sc) => (sc.component === 'story-lesson' ? { ...sc, props: { ...sc.props, label } } : sc)),
  };
}
