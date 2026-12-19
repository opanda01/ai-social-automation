import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { AdimDraft, AdimScript, adimIssues, adimToScript } from './adim-adim.js';

const SAMPLE = resolve(import.meta.dirname, '../../../video/samples/adim-adim-01.json');
const base = () => AdimDraft.parse(JSON.parse(readFileSync(SAMPLE, 'utf8')).draft);

test('the sample passes every rule and becomes a valid script', () => {
  assert.deepEqual(adimIssues(base()), []);
  const script = adimToScript(base());
  assert.doesNotThrow(() => AdimScript.parse(script));
  assert.deepEqual(script.scenes.filter((s) => s.component === 'step-card').map((s) => s.props.no), [1, 2, 3, 4]);
});

test('rule breaks are caught: no mistake card, wrong order, long hook, number without a source, no official claim, no AI note', () => {
  const d = base();
  const noMistake = { ...d, scenes: d.scenes.filter((s) => s.component !== 'step-mistake') };
  assert.match(adimIssues(noMistake).join(), /step-mistake/);
  const swapped = { ...d, scenes: [...d.scenes.slice(0, -2), d.scenes.at(-1)!, d.scenes.at(-2)!] };
  assert.match(adimIssues(swapped).join(), /last scene must be step-close/);
  const longHook = { ...d, scenes: [{ ...d.scenes[0]!, voiceover: 'A password manager explained in simple steps' }, ...d.scenes.slice(1)] } as AdimDraft;
  assert.match(adimIssues(longHook).join(), /Hook has/);
  const card = d.scenes[1]!;
  const numbered = { ...d, scenes: [d.scenes[0]!, { ...card, text: 'Costs 5 dollars a month' }, ...d.scenes.slice(2)] } as AdimDraft;
  assert.match(adimIssues(numbered).join(), /number but no source/);
  assert.match(adimIssues({ ...d, claims: [{ ...d.claims[0]!, sourceUrl: 'http://example.org' }] }).join(), /official claim/);
  assert.match(adimIssues({ ...d, caption: 'Nothing about the voice.' }).join(), /AI-made/);
});

test('Turkish claim kinds from older scripts are still accepted', () => {
  const d = base();
  assert.doesNotThrow(() => AdimDraft.parse({ ...d, claims: [{ ...d.claims[0]!, kind: 'resmi' }] }));
});
