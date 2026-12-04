import type { LLMProvider, LLMRequest, LLMResult } from '@ro/llm';
import sampleDraft from './fixtures/diyojen-taslak.json' with { type: 'json' };

/**
 * Ücretsiz test sağlayıcısı: API'ye gitmez, verilen hazır yanıtları sırayla döndürür.
 * Yanıt yine istekteki zod şemasıyla doğrulanır (gerçek sağlayıcıyla aynı davranış).
 */
export class FakeLLM implements LLMProvider {
  readonly calls: { tier: string; promptVersion: string; system: string; user: string }[] = [];
  constructor(private readonly replies: Record<string, unknown[]>) {}

  async generate<T>(req: LLMRequest<T>): Promise<LLMResult<T>> {
    this.calls.push({ tier: req.tier, promptVersion: req.promptVersion, system: req.system, user: req.user });
    const queue = this.replies[req.promptVersion];
    const next = queue?.shift();
    if (next === undefined) throw new Error(`FakeLLM: "${req.promptVersion}" için hazır yanıt yok`);
    return {
      data: req.schema.parse(next),
      model: `sahte-${req.tier}`,
      promptVersion: req.promptVersion,
      usage: { inputTokens: 0, outputTokens: 0 },
      costUsd: 0,
    };
  }
}

/**
 * API anahtarı yokken kullanılan sahte model: her çağrıda örnek taslağı (İskender & Diyojen)
 * ve "sorun yok" kontrolünü döndürür. Konu ne olursa olsun aynı hikâye gelir; yalnızca hattı denemek içindir.
 */
export function sampleFakeLLM(): FakeLLM {
  return new FakeLLM({ 'psy-story@1': [structuredClone(sampleDraft)], 'psy-review@1': [{ issues: [] }] });
}
