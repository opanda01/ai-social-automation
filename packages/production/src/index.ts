import { llmFor, type LLMProvider } from '@ro/llm';
import { sampleFakeLLM } from '@ro/pipeline';

export * from './approval.js';
export * from './daily.js';
export * from './notify.js';
export * from './plan.js';
export * from './similarity.js';
export { probeVideo } from './probe.js';
export { processTelegramDecisions, type ManualHandler } from './telegram-poll.js';
export * as repo from './repo.js';

/**
 * Script source, chosen by LLM_MODU: pool (havuz) → prepared scripts, no model; fake (sahte) → sample draft without an API;
 * anything else is a provider name from the @ro/llm registry (default: claude).
 * A missing setting is an error, so a fake script is never sent to approval by accident.
 * The fake model is created anew every time (its answer queue runs out).
 */
export function llmFromEnv(): { make: () => LLMProvider | undefined; label: string; pool: boolean } {
  const mode = process.env.LLM_MODU || 'claude';
  if (mode === 'havuz' || mode === 'pool') return { make: () => undefined, label: 'havuz (Claude Code)', pool: true };
  if (mode === 'sahte' || mode === 'fake') return { make: sampleFakeLLM, label: 'fake (no API)', pool: false };
  return { ...llmFor(mode), pool: false };
}

export { errorText } from './errors.js';
