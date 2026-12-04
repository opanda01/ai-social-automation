import assert from 'node:assert/strict';
import test from 'node:test';
import { generatePuzzleScript } from '@ro/pipeline';
import { ScriptSchema } from '@ro/pipeline/script';
import { silentScript } from './silent.js';

test('sessiz bulmaca: seslendirme notu yok, ses lisansı yayını engellemiyor', () => {
  for (const id of ['geri-sayim', 'kim-yalan-soyluyor']) {
    const s = silentScript(generatePuzzleScript(id, 7, new Set()).script);
    assert.ok(!s.caption.includes('Seslendirme'));
    assert.equal(s.voice?.publishable, true);
    assert.ok(s.scenes.every((sc) => !sc.audio));
    ScriptSchema.parse(s);
  }
});
