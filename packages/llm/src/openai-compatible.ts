import { z } from 'zod';
import { LLMRefusalError, LLMSchemaError, type LLMProvider, type LLMRequest, type LLMResult } from './provider.js';

export interface OpenAICompatibleOptions {
  /** e.g. http://localhost:11434/v1 for Ollama. */
  baseUrl: string;
  model: string;
  apiKey?: string;
}

/**
 * Any server with an OpenAI-style /chat/completions endpoint (local Ollama, LM Studio, hosted services).
 * Cost is not known here and is reported as 0: check your provider's pricing.
 */
export class OpenAICompatibleProvider implements LLMProvider {
  constructor(private o: OpenAICompatibleOptions) {}

  async generate<T>(req: LLMRequest<T>): Promise<LLMResult<T>> {
    const schema = JSON.stringify(z.toJSONSchema(req.schema, { io: 'output' }));
    const res = await fetch(`${this.o.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(this.o.apiKey ? { authorization: `Bearer ${this.o.apiKey}` } : {}) },
      body: JSON.stringify({
        model: this.o.model,
        max_tokens: req.maxTokens ?? 16000,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: `${req.system}\n\nAnswer with one JSON object that matches this JSON schema:\n${schema}` },
          { role: 'user', content: req.user },
        ],
      }),
      signal: AbortSignal.timeout(600_000),
    });
    if (!res.ok) throw new Error(`LLM request failed (${res.status}): ${(await res.text()).slice(0, 300)}`);

    const body = (await res.json()) as {
      model?: string;
      choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const choice = body.choices?.[0];
    if (choice?.message?.refusal || choice?.finish_reason === 'content_filter') throw new LLMRefusalError(`The model refused (${req.promptVersion})`);
    if (choice?.finish_reason === 'length') throw new LLMSchemaError('Output was cut off at max_tokens');

    let json: unknown;
    try {
      json = JSON.parse(choice?.message?.content ?? '');
    } catch {
      throw new LLMSchemaError('The answer was not valid JSON');
    }
    const parsed = req.schema.safeParse(json);
    if (!parsed.success) throw new LLMSchemaError(z.prettifyError(parsed.error));
    return {
      data: parsed.data,
      model: body.model ?? this.o.model,
      promptVersion: req.promptVersion,
      usage: { inputTokens: body.usage?.prompt_tokens ?? 0, outputTokens: body.usage?.completion_tokens ?? 0 },
      costUsd: 0,
    };
  }
}
