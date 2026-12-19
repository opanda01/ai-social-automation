import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { toClaudeSchema } from './schema.js';
import { LLMRefusalError, LLMSchemaError, type LLMProvider, type LLMRequest, type LLMResult, type Tier } from './provider.js';

const MODELS: Record<Tier, { id: string; inUsdPerM: number; outUsdPerM: number }> = {
  fast: { id: 'claude-haiku-5-5', inUsdPerM: 0.1, outUsdPerM: 0.5 },
  smart: { id: 'claude-sonnet-5-5', inUsdPerM: 2, outUsdPerM: 10 },
};

export class ClaudeProvider implements LLMProvider {
  private client: Anthropic | undefined;

  /** Loaded on first use: the package is optional, so users of other providers never need it. ANTHROPIC_API_KEY comes from the environment. */
  private async load(): Promise<Anthropic> {
    if (this.client) return this.client;
    let mod: typeof import('@anthropic-ai/sdk');
    try {
      mod = await import('@anthropic-ai/sdk');
    } catch {
      throw new Error('The Claude provider needs the package "@anthropic-ai/sdk". Install it with: npm install @anthropic-ai/sdk');
    }
    return (this.client = new mod.default());
  }

  async generate<T>(req: LLMRequest<T>): Promise<LLMResult<T>> {
    const model = MODELS[req.tier];

    const client = await this.load();
    const response = await client.beta.messages.create({
      model: model.id,
      max_tokens: req.maxTokens ?? 16000,
      system: req.system,
      messages: [{ role: 'user', content: req.user }],
      output_config: {
        effort: req.tier === 'fast' ? 'low' : 'medium',
        format: { type: 'json_schema', schema: toClaudeSchema(req.schema) },
      },
      // Sonnet 5.5: güvenlik sınıflandırıcısı reddederse sunucu tarafında yedek modele düşer.
      ...(req.tier === 'smart' ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);

    if (response.stop_reason === 'refusal') {
      throw new LLMRefusalError(`Model reddetti (${req.promptVersion})`);
    }
    if (response.stop_reason === 'max_tokens') {
      throw new LLMSchemaError('Output was cut off at max_tokens');
    }

    const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    const parsed = req.schema.safeParse(JSON.parse(text));
    if (!parsed.success) throw new LLMSchemaError(z.prettifyError(parsed.error));

    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    return {
      data: parsed.data,
      model: response.model,
      promptVersion: req.promptVersion,
      usage: { inputTokens, outputTokens },
      costUsd: (inputTokens * model.inUsdPerM + outputTokens * model.outUsdPerM) / 1_000_000,
    };
  }
}
