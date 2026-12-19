import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { DAMGA_ID, DY_ID, DamgaScript, DogruYanlisScript, YarismaDraft, answerText, yarismaIssues, yarismaToScript } from './yarisma.js';

const SAMPLE = resolve(import.meta.dirname, '../../../video/samples/yarisma-01.json');
const base = () => YarismaDraft.parse(JSON.parse(readFileSync(SAMPLE, 'utf8')).draft);
const trueFalse = (lang: 'en' | 'tr' = 'en') => {
  const d = base();
  const options = lang === 'en' ? ['TRUE', 'FALSE'] : ['DOĞRU', 'YANLIŞ'];
  return { ...d, questions: d.questions.map((q, i) => ({ ...q, options, correct: i === 1 ? 1 : 0 })) } as YarismaDraft;
};

test('the sample passes every rule and becomes a valid script with a minimum length per scene', () => {
  assert.deepEqual(yarismaIssues(base(), DAMGA_ID), []);
  const script = yarismaToScript(base(), DAMGA_ID);
  assert.doesNotThrow(() => DamgaScript.parse(script));
  assert.deepEqual(script.scenes.map((s) => s.component), ['quiz-hook', 'quiz-count', 'quiz-answer', 'quiz-count', 'quiz-answer', 'quiz-count', 'quiz-answer', 'quiz-close']);
  assert.ok(script.scenes.every((s) => s.minDurationSec === s.durationSec));
  assert.equal(script.claims.length, 3);
});

test('true/false quiz: options in either language, answer read in the same language', () => {
  assert.deepEqual(yarismaIssues(trueFalse('en'), DY_ID), []);
  assert.deepEqual(yarismaIssues(trueFalse('tr'), DY_ID), []);
  assert.doesNotThrow(() => DogruYanlisScript.parse(yarismaToScript(trueFalse('en'), DY_ID)));
  const [a, b] = trueFalse('en').questions;
  assert.match(answerText(a!, DY_ID), /^True\./);
  assert.match(answerText(b!, DY_ID), /^False\./);
  assert.match(answerText(trueFalse('tr').questions[0]!, DY_ID), /^Doğru\./);
  assert.match(yarismaIssues(base(), DY_ID).join(), /must be TRUE \/ FALSE/);
});

test('the answer is not said twice when the explanation already contains it', () => {
  const [q1, q2] = base().questions;
  assert.equal(answerText(q1!, DAMGA_ID), q1!.explanation); // "Mercury orbits..." already says Mercury
  assert.equal(answerText({ ...q2!, explanation: 'It is bigger than all land combined.' }, DAMGA_ID), 'Pacific. It is bigger than all land combined.');
  assert.equal(answerText({ ...q1!, explanation: 'Closest planet to the Sun (USD).' }, DAMGA_ID).includes('(USD)'), false);
});

test('rule breaks are caught: long hook, answer index past the options, same option twice, same position, made-up share', () => {
  const d = base();
  assert.match(yarismaIssues({ ...d, hook: 'Three quick science questions for you now' }, DAMGA_ID).join(), /Hook has/);
  const q = d.questions;
  assert.match(yarismaIssues({ ...d, questions: [{ ...q[0]!, options: ['A', 'B'], correct: 2 }, q[1]!, q[2]!] }, DAMGA_ID).join(), /past the last option/);
  assert.match(yarismaIssues({ ...d, questions: [{ ...q[0]!, options: ['Mars', 'mars', 'Venus'] }, q[1]!, q[2]!] }, DAMGA_ID).join(), /written twice/);
  assert.match(yarismaIssues({ ...d, questions: q.map((x) => ({ ...x, correct: 0 })) as YarismaDraft['questions'] }, DAMGA_ID).join(), /same position/);
  assert.match(yarismaIssues({ ...d, caption: '99% of people get this wrong' }, DAMGA_ID).join(), /share claims/);
});
