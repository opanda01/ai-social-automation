import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { z } from 'zod';
import { LLMSchemaError } from './provider.js';
import { llmFor } from './registry.js';

test('unknown names and missing settings fail early', () => {
  assert.throws(() => llmFor('toString', {}), /Unknown LLM_MODU/);
  assert.throws(() => llmFor('claude', {}), /ANTHROPIC_API_KEY not set/);
  assert.throws(() => llmFor('openai-compatible', { LLM_MODEL: 'm' }), /LLM_BASE_URL not set/);
});

test('openai-compatible: validates the answer against the schema', async () => {
  const answers = ['{"title":"ok"}', 'not json'];
  const server = createServer((req, res) => {
    assert.equal(req.url, '/v1/chat/completions');
    req.resume().on('end', () => res.end(JSON.stringify({ choices: [{ message: { content: answers.shift() } }] })));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  try {
    const { port } = server.address() as { port: number };
    const llm = llmFor('openai-compatible', { LLM_BASE_URL: `http://127.0.0.1:${port}/v1/`, LLM_MODEL: 'local' }).make();
    const req = { tier: 'fast' as const, promptVersion: 't', system: 's', user: 'u', schema: z.object({ title: z.string() }) };
    assert.deepEqual((await llm.generate(req)).data, { title: 'ok' });
    await assert.rejects(llm.generate(req), LLMSchemaError);
  } finally {
    server.close();
  }
});
