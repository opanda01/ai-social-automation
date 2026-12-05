import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Niche } from '@ro/core';
import { NicheSchema } from '@ro/core';
import { FakeLLM } from './fake-llm.js';
import { explainerSystemPrompt, generateExplainer } from './explainer.js';
// @ts-expect-error plain script without types
import { buildNiche } from '../../../../scripts/niche.mjs';

const niche: Niche = NicheSchema.parse(buildNiche({ name: 'Evde Kahve ☕', about: 'Brewing coffee at home', tone: '', avoid: 'brand ads; prices', language: 'en', timezone: 'Europe/Istanbul' }));

test('the answers from the wizard make a valid niche and reach the prompt', () => {
  assert.equal(niche.slug, 'my-evde-kahve');
  const prompt = explainerSystemPrompt(niche);
  for (const part of ['Brewing coffee at home', 'brand ads', 'prices', 'English']) assert.ok(prompt.includes(part), part);
});

test('an explainer needs no source', async () => {
  const scene = (component: string, id: string, voiceover: string, more: object = {}) => ({ component, id, voiceover, artBrief: 'a cup', ...more });
  const words = 'Hot water pulls flavour from coffee much faster';
  const draft = {
    title: 'Water temperature',
    hookType: 'question',
    singleIdea: 'Temperature changes taste',
    scenes: [
      scene('story-cover', 'hook', 'Is your water too hot?', { title: 'Too hot?', kicker: 'COFFEE' }),
      scene('story-scene', 's1', words),
      scene('story-scene', 's2', words),
      scene('story-scene', 's3', words),
      scene('story-scene', 's4', words),
      scene('story-scene', 's5', words),
      scene('story-lesson', 'key', words, { concept: 'Extraction', finding: 'Heat speeds extraction', source: '' }),
      scene('story-question', 'ask', 'Which do you use?', { onScreenText: 'Which one?', options: ['Kettle', 'Cold brew'] }),
    ],
    closing: 'Which do you use?',
    claims: [],
    caption: 'Is your water too hot?',
    hashtags: ['#coffee'],
  };
  const { script } = await generateExplainer(new FakeLLM({ 'explainer@1': [draft] }), { niche, topic: 'water' });
  assert.equal(script.formatId, 'anlatim');
  assert.equal(script.lang, 'en');
});
