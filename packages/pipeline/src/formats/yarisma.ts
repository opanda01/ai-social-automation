import { z } from 'zod';
import { ScriptSchema, type Script } from '../script.js';

/**
 * Quiz (template Yarisma). Any topic: 3 questions, a countdown for each, then the answer with a one-line explanation and a source.
 * Two formats share the template: "damga-turu" (3 options) and "dogru-yanlis" (TRUE / FALSE).
 * With a voice, the hook, the question, "answer + explanation" and the close are read; the options are not (the countdown gets time to run).
 * Without a voice: only text, countdown ticks and music. Every right answer earns the viewer one stamp.
 */
export const DAMGA_ID = 'damga-turu';
export const DY_ID = 'dogru-yanlis';
/** The two options of a true/false quiz, in the language of the script. */
export const DY_OPTIONS = { en: ['TRUE', 'FALSE'], tr: ['DOĞRU', 'YANLIŞ'] } as const;

/** Scene lengths (s). The first question's countdown starts in the hook scene (2 + 3 = 5 s). */
export const DURATIONS = { hook: 2, count: [3, 5, 6], answer: 3.2, close: 2.8 } as const;

const Question = z.object({
  question: z.string().min(8).max(64),
  options: z.array(z.string().min(1).max(18)).min(2).max(3),
  /** Index of the right option (from 0). */
  correct: z.number().int().min(0).max(2),
  explanation: z.string().min(8).max(72),
  sourceName: z.string().min(2).max(30),
  sourceUrl: z.url(),
});
export type Question = z.infer<typeof Question>;

export const YarismaDraft = z.object({
  title: z.string(),
  /** The topic of the video, shown at the top of the screen: "Capital city trap". */
  topic: z.string().min(3).max(22),
  hook: z.string().min(3).max(40),
  questions: z.array(Question).length(3),
  closing: z.string().min(3).max(40),
  /** A line under the close that is specific to this video, e.g. "Part 2: rules at home". Not read aloud. */
  closingSub: z.string().min(3).max(44).optional(),
  caption: z.string().max(2200),
  hashtags: z.array(z.string()).max(5),
});
export type YarismaDraft = z.infer<typeof YarismaDraft>;

const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
const isTurkishPair = (o: readonly string[]) => o.join().toLocaleUpperCase('tr') === DY_OPTIONS.tr.join();
const isEnglishPair = (o: readonly string[]) => o.join().toUpperCase() === DY_OPTIONS.en.join();

export function yarismaIssues(d: YarismaDraft, formatId: string): string[] {
  const issues: string[] = [];
  if (words(d.hook) > 6) issues.push(`Hook has ${words(d.hook)} words; at most 6`);
  d.questions.forEach((q, i) => {
    const n = `Question ${i + 1}`;
    if (q.correct >= q.options.length) issues.push(`${n}: the right option's index is past the last option`);
    if (new Set(q.options.map((x) => x.toLowerCase())).size !== q.options.length) issues.push(`${n}: the same option is written twice`);
    if (formatId === DY_ID && !isEnglishPair(q.options) && !isTurkishPair(q.options)) issues.push(`${n}: the options must be ${DY_OPTIONS.en.join(' / ')} (or ${DY_OPTIONS.tr.join(' / ')})`);
    if (formatId === DAMGA_ID && q.options.length !== 3) issues.push(`${n}: needs 3 options`);
  });
  if (new Set(d.questions.map((q) => q.correct)).size === 1) issues.push('All three right answers sit in the same position; change at least one');
  const text = [d.hook, d.closing, d.caption, ...d.questions.flatMap((q) => [q.question, q.explanation])].join(' ');
  if (/%\s?\d+['’]?[^\s]*\s+(bil|çöz|yap)|\b\d+\s?% of (people|you)\b/i.test(text)) issues.push('Made-up share claims ("99% get this wrong") are not allowed');
  return issues;
}

/** What the answer scene reads. If the explanation already says the answer it is not repeated. A currency code like "(HUF)" is not read. */
export function answerText(q: Question, formatId: string): string {
  const explanation = q.explanation.replace(/\s*\([A-Z]{3}\)/g, '');
  const answer = q.options[q.correct]!;
  if (formatId === DY_ID) {
    const turkish = isTurkishPair(q.options);
    return `${q.correct === 0 ? (turkish ? 'Doğru' : 'True') : turkish ? 'Yanlış' : 'False'}. ${explanation}`;
  }
  return explanation.toLowerCase().includes(answer.toLowerCase()) ? explanation : `${answer}. ${explanation}`;
}

export function yarismaToScript(d: YarismaDraft, formatId: string): Script {
  let cursor = 0;
  const scenes: Script['scenes'] = [];
  const add = (id: string, component: string, durationSec: number, props: Record<string, unknown>, voiceover = '', onScreenText?: string) => {
    scenes.push({ id, component, startSec: Math.round(cursor * 10) / 10, durationSec, minDurationSec: durationSec, voiceover, ...(onScreenText ? { onScreenText } : {}), props, aiGenerated: false });
    cursor += durationSec;
  };
  add('hook', 'quiz-hook', DURATIONS.hook, { topic: d.topic, questions: d.questions }, d.hook, d.topic);
  d.questions.forEach((q, i) => {
    add(`q${i + 1}-count`, 'quiz-count', DURATIONS.count[i]!, { round: i }, q.question);
    add(`q${i + 1}-answer`, 'quiz-answer', DURATIONS.answer, { round: i }, answerText(q, formatId));
  });
  add('close', 'quiz-close', DURATIONS.close, d.closingSub ? { sub: d.closingSub } : {}, d.closing, d.closing);
  return {
    formatId,
    title: d.title,
    hookType: 'challenge',
    hookText: d.hook,
    singleIdea: d.questions.map((q) => `${q.question} ${q.options[q.correct]}`).join(' · '),
    scenes,
    closing: d.closing,
    claims: d.questions.map((q) => ({ text: `${q.question} → ${q.options[q.correct]}`, sourceUrl: q.sourceUrl, sourceTitle: q.sourceName })),
    caption: d.caption,
    hashtags: d.hashtags,
  };
}

const scriptSchema = (formatId: string) =>
  ScriptSchema.superRefine((s, ctx) => {
    if (s.formatId !== formatId) ctx.addIssue({ code: 'custom', message: `formatId must be "${formatId}"` });
    if (s.claims.length < 3) ctx.addIssue({ code: 'custom', message: 'Every question needs a source' });
  });
export const DamgaScript = scriptSchema(DAMGA_ID);
export const DogruYanlisScript = scriptSchema(DY_ID);
