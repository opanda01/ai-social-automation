import type { SynthContext, SynthResult, TtsProvider } from './providers.js';

export interface RouterOptions {
  /** Voices a line goes to when its speaker has none of its own. */
  default: TtsProvider;
  /** Speaker (cast id) → the provider that voices that character. */
  speakers?: Readonly<Record<string, TtsProvider>>;
}

/**
 * Different characters, different voices: e.g. one character with your own cloned voice and the rest with Google.
 * The scene's speaker (props `who` / `from`) picks the provider. A router is publishable only if every voice in it is.
 * Spending is counted per real provider (see `route`), not for the router as a whole.
 */
export function voiceRouter(o: RouterOptions): TtsProvider {
  const all = [o.default, ...Object.values(o.speakers ?? {})];
  const unique = [...new Set(all)];
  const pick = (ctx: SynthContext): TtsProvider => (ctx.speaker !== undefined && Object.hasOwn(o.speakers ?? {}, ctx.speaker) ? o.speakers![ctx.speaker]! : o.default);
  return {
    id: `router(${unique.map((p) => p.id).join('+')})`,
    voiceId: unique.map((p) => p.voiceId).join('+'),
    license: unique.map((p) => `${p.id}: ${p.license}`).join(' | '),
    publishable: unique.every((p) => p.publishable),
    route: pick,
    synthesize: (text, outWav, speed, ctx = {}): Promise<void | SynthResult> => pick(ctx).synthesize(text, outWav, speed, ctx),
    async prepare(texts, contexts = []) {
      // Each provider is told only about the lines it will voice
      for (const p of unique) {
        const idx = texts.map((_, i) => i).filter((i) => pick(contexts[i] ?? {}) === p);
        if (idx.length) await p.prepare?.(idx.map((i) => texts[i]!), idx.map((i) => contexts[i] ?? {}));
      }
    },
  };
}
