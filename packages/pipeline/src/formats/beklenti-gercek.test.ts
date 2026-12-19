import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { BeklentiDraft, BeklentiScript, beklentiIssues, beklentiToScript } from './beklenti-gercek.js';

const SAMPLE = resolve(import.meta.dirname, '../../../video/samples/beklenti-gercek-01.json');
const base = () => BeklentiDraft.parse(JSON.parse(readFileSync(SAMPLE, 'utf8')).draft);

test('the sample passes every rule and becomes a valid script', () => {
  assert.deepEqual(beklentiIssues(base()), []);
  const script = beklentiToScript(base());
  assert.doesNotThrow(() => BeklentiScript.parse(script));
  assert.equal(script.scenes.filter((s) => s.component === 'bg-pair').length, 3);
});

test('rule breaks are caught: too few pairs, no punchline, a stray scene in the middle, long hook, no AI note', () => {
  const d = base();
  const pairs = d.scenes.filter((s) => s.component === 'bg-pair');
  const few = { ...d, scenes: [d.scenes[0]!, pairs[0]!, d.scenes.at(-1)!] } as BeklentiDraft;
  assert.match(beklentiIssues(few).join(), /pairs; must be 3-4/);
  assert.match(beklentiIssues({ ...d, scenes: d.scenes.slice(0, -1) }).join(), /bg-punch/);
  const stray = { ...d, scenes: [d.scenes[0]!, d.scenes[0]!, ...d.scenes.slice(1)] } as BeklentiDraft;
  assert.match(beklentiIssues(stray).join(), /Only bg-pair/);
  const longHook = { ...d, scenes: [{ ...d.scenes[0]!, voiceover: 'Learning to cook for the very first time ever' }, ...d.scenes.slice(1)] } as BeklentiDraft;
  assert.match(beklentiIssues(longHook).join(), /Hook has/);
  assert.match(beklentiIssues({ ...d, caption: 'Nothing about the voice.' }).join(), /AI-made/);
});
