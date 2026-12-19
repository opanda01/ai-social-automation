import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { AnlatiDraft, AnlatiScript, anlatiIssues, anlatiToScript } from './anlati.js';

const SAMPLE = resolve(import.meta.dirname, '../../../video/samples/anlati-01.json');
const base = () => AnlatiDraft.parse(JSON.parse(readFileSync(SAMPLE, 'utf8')).draft);

test('the sample passes every rule and becomes a valid script with the cover text on the first scene', () => {
  assert.deepEqual(anlatiIssues(base()), []);
  const s = anlatiToScript(base());
  assert.doesNotThrow(() => AnlatiScript.parse(s));
  assert.equal(s.scenes[0]!.onScreenText, 'One line a day');
  assert.ok(s.scenes.every((x) => x.component === 'tell-scene' && x.props.sahne));
});

test('rule breaks are caught: long first sentence, too long a sentence, repeated ids, too few words, no AI note', () => {
  const d = base();
  assert.match(anlatiIssues({ ...d, scenes: [{ ...d.scenes[0]!, voiceover: 'I kept a small notebook for many years' }, ...d.scenes.slice(1)] }).join(), /first sentence/);
  const long = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen';
  assert.match(anlatiIssues({ ...d, scenes: [d.scenes[0]!, { ...d.scenes[1]!, voiceover: long }, ...d.scenes.slice(2)] }).join(), /Sentence 2 has 19/);
  assert.match(anlatiIssues({ ...d, scenes: d.scenes.map((x) => ({ ...x, id: 's1' })) }).join(), /different/);
  assert.match(anlatiIssues({ ...d, scenes: d.scenes.map((x) => ({ ...x, voiceover: 'Short.' })) }).join(), /words in total/);
  assert.match(anlatiIssues({ ...d, caption: 'Nothing here.' }).join(), /AI-made/);
});

test('a scene without a valid drawing is rejected; a drawing needs at least one object', () => {
  const s = anlatiToScript(base());
  assert.throws(() => AnlatiScript.parse({ ...s, scenes: s.scenes.map((x, i) => (i === 2 ? { ...x, props: {} } : x)) }), /every scene needs a valid/);
  assert.throws(() => AnlatiDraft.parse({ ...base(), scenes: base().scenes.map((x) => ({ ...x, scene: { ogeler: [] } })) }));
});
