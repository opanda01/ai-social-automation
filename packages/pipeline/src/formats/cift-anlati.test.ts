import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { CiftAnlatiDraft, CiftAnlatiScript, ciftAnlatiIssues, ciftAnlatiToScript } from './cift-anlati.js';

const SAMPLE = resolve(import.meta.dirname, '../../../video/samples/cift-anlati-01.json');
const base = () => CiftAnlatiDraft.parse(JSON.parse(readFileSync(SAMPLE, 'utf8')).draft);

test('the sample passes every rule and becomes a valid script; the hook scene is within 2.5 s', () => {
  assert.deepEqual(ciftAnlatiIssues(base()), []);
  const s = ciftAnlatiToScript(base(), 'en');
  assert.doesNotThrow(() => CiftAnlatiScript.parse(s));
  assert.ok(s.scenes[0]!.durationSec <= 2.5);
  assert.equal(s.lang, 'en');
  assert.deepEqual(s.scenes[0]!.props, { who: 'ece', expression: 'sinirli', reproach: true });
});

test('rule breaks are caught: long first line, one speaker only, repeated ids, too many reproaches, no AI note', () => {
  const d = base();
  const l = d.lines;
  assert.match(ciftAnlatiIssues({ ...d, lines: [{ ...l[0]!, text: 'You promised me you would do them today' }, ...l.slice(1)] }).join(), /first line/);
  assert.match(ciftAnlatiIssues({ ...d, lines: l.map((x) => ({ ...x, who: 'ece' as const })) }).join(), /Both characters/);
  assert.match(ciftAnlatiIssues({ ...d, lines: l.map((x) => ({ ...x, id: 'a' })) }).join(), /different/);
  assert.match(ciftAnlatiIssues({ ...d, lines: l.map((x) => ({ ...x, reproach: true })) }).join(), /At most 2/);
  assert.match(ciftAnlatiIssues({ ...d, caption: 'Nothing.' }).join(), /AI-made/);
});

test('a scene that is not a proper pair-line is rejected; too few lines are rejected', () => {
  const s = ciftAnlatiToScript(base());
  assert.throws(() => CiftAnlatiScript.parse({ ...s, scenes: s.scenes.map((x, i) => (i === 1 ? { ...x, props: { who: 'zed' } } : x)) }), /pair-line/);
  assert.throws(() => CiftAnlatiDraft.parse({ ...base(), lines: base().lines.slice(0, 3) }));
});
