import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ScriptSchema } from '../script.js';
import { generatePuzzleScript } from './generate.js';

const TURKISH = /[çğıöşüÇĞİÖŞÜ]|Cevap|Bulmaca|Yalan/;

for (const format of ['geri-sayim', 'kim-yalan-soyluyor']) {
  test(`${format}: English scripts have no Turkish text and fit the template limits`, () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { script } = generatePuzzleScript(format, seed, new Set(), 'en');
      const s = ScriptSchema.parse(script);
      assert.equal(s.lang, 'en');
      assert.doesNotMatch(JSON.stringify(s).replace(/"(kolay|orta|zor)"/g, ''), TURKISH, `seed ${seed}`);
      const props = s.scenes[0]!.props as {
        rounds?: { question: string; explanation: string }[];
        closing?: string;
        puzzle?: { question: string; statements: string[]; reasoning: string[]; closing: string };
      };
      for (const r of props.rounds ?? []) assert.ok(r.question.length <= 40 && r.explanation.length <= 70, r.explanation);
      if (props.closing) assert.ok(props.closing.length <= 40, props.closing);
      const p = props.puzzle;
      if (p) {
        assert.ok(p.question.length <= 40 && p.closing.length <= 50, p.question);
        assert.ok(p.statements.every((x) => x.length <= 40), p.statements.join());
        assert.ok(p.reasoning.every((x) => x.length <= 60), p.reasoning.join());
      }
    }
  });
}
