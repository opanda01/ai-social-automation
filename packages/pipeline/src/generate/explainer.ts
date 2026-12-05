import type { Niche } from '@ro/core';
import { LLMSchemaError, type LLMProvider } from '@ro/llm';
import { z } from 'zod';
import { scriptChecks } from '../checks.js';
import { ExplainerDraft, ExplainerScript, explainerToScript } from '../formats/anlatim.js';
import type { Script } from '../script.js';
import { StoryRejectedError } from './story.js';

export const EXPLAINER_PROMPT_VERSION = 'explainer@1';
const LANGUAGE = { tr: 'Turkish', en: 'English' } as const;

/** Everything the user said about their niche, as prompt text. */
function aboutNiche(niche: Niche): string {
  return [
    `Account: "${niche.name}"`,
    `What it is about: ${niche.originality.trim()}`,
    `Tone and audience: ${niche.tone}`,
    `Never do this:\n${niche.redLines.map((r) => `- ${r}`).join('\n')}`,
  ].join('\n');
}

export function explainerSystemPrompt(niche: Niche): string {
  return `You write scripts for short vertical videos. Write every viewer-facing text in ${LANGUAGE[niche.language]}.

${aboutNiche(niche)}

Scene order:
1. story-cover: the hook, at most 6 spoken words.
2. 4-6 story-scene: explain one idea step by step. Each voice-over is 7-9 words, never more.
3. one story-lesson: the key point, at most 14 spoken words (concept = short name, finding = one sentence, source = short source or empty).
4. story-question: a question to the viewer with two options.

Total voice-over: 60-85 words. Leave "sahne" and "quote" out.
Accuracy: do not invent facts, numbers, quotes or links. Add a claim only for a source you are sure exists; otherwise leave claims empty and avoid precise statistics.
caption: the hook, then 1-2 useful sentences. hashtags: at most 5, with #.`;
}

export async function generateExplainer(llm: LLMProvider, req: { niche: Niche; topic: string; maxAttempts?: number }) {
  const rejected: string[][] = [];
  let costUsd = 0;
  for (let attempt = 1; attempt <= (req.maxAttempts ?? 2); attempt++) {
    const feedback = rejected.length ? `\n\nThe last draft was rejected, fix these:\n${rejected.at(-1)!.map((i) => `- ${i}`).join('\n')}` : '';
    let script: Script;
    let model: string;
    try {
      const res = await llm.generate({ tier: 'smart', promptVersion: EXPLAINER_PROMPT_VERSION, system: explainerSystemPrompt(req.niche), user: `Topic: ${req.topic}${feedback}`, schema: ExplainerDraft, maxTokens: 16000 });
      costUsd += res.costUsd;
      model = res.model;
      script = explainerToScript(res.data, req.niche.language);
    } catch (e) {
      if (!(e instanceof LLMSchemaError)) throw e;
      rejected.push([`Output did not match the schema: ${e.message}`]);
      continue;
    }
    const parsed = ExplainerScript.safeParse(script);
    // The same checks that would block publishing after approval: better to retry now
    const failed = parsed.success ? scriptChecks(parsed.data).filter((c) => !c.ok) : [];
    if (parsed.success && !failed.length) return { script: parsed.data, promptVersion: EXPLAINER_PROMPT_VERSION, model, attempts: attempt, costUsd };
    rejected.push(parsed.success ? failed.map((c) => `${c.name}: ${c.detail}`) : parsed.error.issues.map((i) => i.message));
  }
  throw new StoryRejectedError(rejected, costUsd);
}

const Review = z.object({
  issues: z.array(z.object({ severity: z.enum(['engel', 'uyari']).describe('engel: must not be approved; uyari: editor should look'), sceneId: z.string(), text: z.string() })),
});

/** Cheap second look against the user's own rules. Does not replace human approval. */
export async function reviewExplainer(llm: LLMProvider, niche: Niche, script: Script) {
  const system = `You check a video script only against these rules; no style advice.\n${niche.redLines.map((r) => `- ${r}`).join('\n')}\n- No invented facts, statistics or quotes.\nIf nothing is wrong, issues is an empty list.`;
  const user = JSON.stringify({ scenes: script.scenes.map((s) => ({ id: s.id, voiceover: s.voiceover, props: s.props })), caption: script.caption, claims: script.claims });
  return llm.generate({ tier: 'fast', promptVersion: 'explainer-review@1', system, user, schema: Review, maxTokens: 4000 });
}

const Topics = z.object({ topics: z.array(z.string().min(3).max(120)).min(1).max(20) });

/** New video topics for the niche, so the daily run does not stop when the list is used up. */
export async function generateTopics(llm: LLMProvider, niche: Niche, existing: readonly string[]) {
  const system = `You plan topics for a short-video account. Write the topics in ${LANGUAGE[niche.language]}.\n\n${aboutNiche(niche)}`;
  const user = `Give 10 new, specific video topics. Do not repeat these:\n${existing.slice(-60).join('\n') || '(none)'}`;
  const res = await llm.generate({ tier: 'fast', promptVersion: 'topics@1', system, user, schema: Topics, maxTokens: 4000 });
  return { topics: res.data.topics, costUsd: res.costUsd };
}
