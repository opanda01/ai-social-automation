import { ClaudeProvider } from './claude.js';
import { OpenAICompatibleProvider } from './openai-compatible.js';
import type { LLMProvider } from './provider.js';

export interface LLMEntry {
  label: string;
  /** Environment variables that must be set. */
  requires: readonly string[];
  create: (env: NodeJS.ProcessEnv) => LLMProvider;
}

const PROVIDERS = new Map<string, LLMEntry>([
  ['claude', { label: 'Claude', requires: ['ANTHROPIC_API_KEY'], create: () => new ClaudeProvider() }],
  [
    'openai-compatible',
    {
      label: 'OpenAI-compatible',
      requires: ['LLM_BASE_URL', 'LLM_MODEL'],
      create: (env) => new OpenAICompatibleProvider({ baseUrl: env.LLM_BASE_URL!, model: env.LLM_MODEL!, apiKey: env.LLM_API_KEY }),
    },
  ],
]);

/** Adds (or replaces) a script model provider; select it with LLM_MODU=<name>. */
export function registerLLM(name: string, entry: LLMEntry): void {
  PROVIDERS.set(name, entry);
}

/** Looks the provider up and checks its settings now, so a bad setup fails before production starts. */
export function llmFor(name: string, env: NodeJS.ProcessEnv = process.env): { label: string; make: () => LLMProvider } {
  const entry = PROVIDERS.get(name);
  if (!entry) throw new Error(`Unknown LLM_MODU "${name}" (available: pool, fake, ${[...PROVIDERS.keys()].join(', ')})`);
  const missing = entry.requires.filter((k) => !env[k]);
  if (missing.length) throw new Error(`${missing.join(', ')} not set. To try without an API set LLM_MODU=fake.`);
  return { label: entry.label, make: () => entry.create(env) };
}
