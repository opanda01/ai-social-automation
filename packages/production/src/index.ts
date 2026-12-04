import { ClaudeProvider, type LLMProvider } from '@ro/llm';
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
 * Senaryo modeli: LLM_MODU=havuz → hazır senaryo havuzu (LLM yok); sahte → API'siz örnek taslak; anahtar varsa Claude.
 * Anahtar yok ve sahte de seçilmemişse açık hata (sessizce sahte üretip onaya göndermesin).
 * Sahte model her seferinde yeni oluşturulur (yanıt kuyruğu tükenir).
 */
export function llmFromEnv(): { make: () => LLMProvider | undefined; label: string; pool: boolean } {
  if (process.env.LLM_MODU === 'havuz') return { make: () => undefined, label: 'havuz (Claude Code)', pool: true };
  if (process.env.LLM_MODU === 'sahte') return { make: sampleFakeLLM, label: 'sahte (API yok)', pool: false };
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY yok. API olmadan denemek için LLM_MODU=sahte ayarla.');
  return { make: () => new ClaudeProvider(), label: 'Claude', pool: false };
}

export { errorText } from './errors.js';
