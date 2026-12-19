import { z } from 'zod';
import { ScriptSchema, type Script } from '../script.js';

/**
 * Clip montage (template KlipMontaj): 3-4 ready clips joined with soft crossfades; no speech.
 * Texts: hook (first 2.5 s, over the first clip), short middle texts, closing card (last clip).
 * The clips set the length; the script only carries the texts.
 */
export const FORMAT_ID = 'klip-montaj';
/** Crossfade between two clips (s): the next clip starts this much early. */
export const CROSSFADE_SEC = 0.5;
export const HOOK_SEC = 2.5;

export const MontageDraft = z.object({
  title: z.string(),
  hookType: ScriptSchema.shape.hookType,
  hook: z.string().min(1).max(40).refine((t) => t.trim().split(/\s+/).length <= 6, 'the hook has at most 6 words'),
  /** Short texts over the middle clips, in order (a clip without one stays clean). */
  texts: z.array(z.string().min(1).max(48)).max(3).default([]),
  closing: z.string().min(1).max(40),
  caption: z.string().max(2200),
  hashtags: z.array(z.string()).max(5),
});
export type MontageDraft = z.infer<typeof MontageDraft>;

export interface Clip {
  /** Path relative to the video package's public folder. */
  src: string;
  durationSec: number;
  /** A wide (16:9) clip: the template shows it in the middle over a blurred copy of itself. */
  wide?: boolean;
  /** Made by an AI model (for the platform's AI label). */
  aiGenerated?: boolean;
}

const round = (n: number) => Math.round(n * 100) / 100;

export function montageToScript(d: MontageDraft, clips: readonly Clip[]): Script {
  if (clips.length < 3 || clips.length > 4) throw new Error(`A montage needs 3-4 clips, ${clips.length} given`);
  let cursor = 0;
  const scenes: Script['scenes'] = [];
  const texts = [...d.texts];
  // With 3 clips up to 10 s of each is used (29 s in all); with 4 clips 8 s (30.5 s)
  const most = clips.length === 3 ? 10 : 8;
  clips.forEach((k, i) => {
    const last = i === clips.length - 1;
    // In a crossfade two clips overlap: the next one starts CROSSFADE_SEC early
    const length = Math.min(k.durationSec, most) - (last ? 0 : CROSSFADE_SEC);
    const add = (id: string, component: string, durationSec: number, text?: string) => {
      scenes.push({ id, component, startSec: round(cursor), durationSec: round(durationSec), voiceover: '', ...(text ? { onScreenText: text } : {}), props: { src: k.src, ...(k.wide ? { wide: true } : {}) }, aiGenerated: !!k.aiGenerated });
      cursor += durationSec;
    };
    if (i === 0) {
      add('hook', 'clip-hook', HOOK_SEC, d.hook);
      add('clip-1', 'clip', length - HOOK_SEC, texts.shift());
    } else if (last) add('closing', 'clip-closing', length, d.closing);
    else add(`clip-${i + 1}`, 'clip', length, texts.shift());
  });
  return {
    formatId: FORMAT_ID,
    title: d.title,
    hookType: d.hookType,
    hookText: d.hook,
    singleIdea: d.title,
    scenes,
    closing: d.closing,
    claims: [],
    caption: d.caption,
    hashtags: d.hashtags,
    voice: { provider: 'none', voiceId: '-', license: 'No speech; the clips\' own sound and our own music', publishable: true, musicVolume: 0.25 },
  };
}

/** Problems with the clips themselves, before anything is rendered. */
export function montageIssues(clips: readonly Clip[]): string[] {
  const issues: string[] = [];
  if (clips.length < 3 || clips.length > 4) issues.push(`${clips.length} clips; a montage needs 3-4`);
  clips.forEach((k, i) => {
    if (k.durationSec < 3) issues.push(`Clip ${i + 1} is ${k.durationSec.toFixed(1)} s; at least 3 s is needed`);
  });
  if (clips[0] && clips[0].durationSec < HOOK_SEC + 1) issues.push(`Clip 1 is shorter than ${HOOK_SEC + 1} s; the hook needs ${HOOK_SEC} s plus a moment`);
  return issues;
}

export const MontageScript = ScriptSchema.superRefine((s, ctx) => {
  if (s.formatId !== FORMAT_ID) ctx.addIssue({ code: 'custom', message: `formatId must be "${FORMAT_ID}"` });
  const total = s.scenes.reduce((t, sc) => t + sc.durationSec, 0);
  if (total > 32) ctx.addIssue({ code: 'custom', message: `A clip montage must be 20-32 s, got ${total.toFixed(1)} s` });
});
