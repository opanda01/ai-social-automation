import type { z } from 'zod';

/**
 * Plan, "LLM kararı": iş bölümü
 *  - fast  → eleme, etiketleme, kontrol (Haiku)
 *  - smart → senaryo, haftalık analiz yorumu (Sonnet)
 * Sayıları SQL hesaplar; model yalnızca yorumlar ve öneri yazar.
 */
export type Tier = 'fast' | 'smart';

export interface LLMRequest<T> {
  tier: Tier;
  /** Prompt sürümü; content.prompt_version alanına yazılır. */
  promptVersion: string;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  maxTokens?: number;
}

export interface LLMResult<T> {
  data: T;
  model: string;
  promptVersion: string;
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number;
}

export interface LLMProvider {
  generate<T>(req: LLMRequest<T>): Promise<LLMResult<T>>;
}

export class LLMRefusalError extends Error {}
export class LLMSchemaError extends Error {}
