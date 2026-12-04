import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { toClaudeSchema } from './schema.js';

const FORBIDDEN = ['maxLength', 'minLength', 'minimum', 'maximum', 'minItems', 'maxItems', 'oneOf', 'prefixItems', '"default"', '$schema'];

test('API\'nin desteklemediği kısıtlar çıkarılır, açıklamaya yazılır', () => {
  const s = z.object({ a: z.string().max(5).describe('kısa'), n: z.number().min(0), l: z.array(z.string()).min(2).max(3), d: z.boolean().default(false) });
  const j = toClaudeSchema(s);
  const text = JSON.stringify(j);
  for (const k of FORBIDDEN) assert.ok(!text.includes(k), `${k} kalmamalı`);
  const props = j.properties as Record<string, { description?: string }>;
  assert.equal(props.a!.description, 'kısa (en fazla 5 karakter)');
  assert.match(props.l!.description!, /en az 2 öğe, en fazla 3 öğe/);
});

test('her nesne kapalı (additionalProperties: false), oneOf → anyOf', () => {
  const s = z.object({ k: z.discriminatedUnion('t', [z.object({ t: z.literal('x'), v: z.string() }), z.object({ t: z.literal('y') })]) });
  const text = JSON.stringify(toClaudeSchema(s));
  assert.equal((text.match(/"type":"object"/g) ?? []).length, (text.match(/"additionalProperties":false/g) ?? []).length);
  assert.ok(text.includes('"anyOf"'));
});

test('"default" ya da "pattern" adlı ALAN silinmez (yalnızca şema kelimesi silinir)', () => {
  const j = toClaudeSchema(z.object({ default: z.string(), pattern: z.string() }));
  assert.deepEqual(Object.keys(j.properties as object).sort(), ['default', 'pattern']);
});

test('z.record ve z.tuple açık hatayla reddedilir', () => {
  assert.throws(() => toClaudeSchema(z.object({ r: z.record(z.string(), z.string()) })), /z\.record/);
  assert.throws(() => toClaudeSchema(z.object({ t: z.tuple([z.string(), z.string()]) })), /z\.tuple/);
});
