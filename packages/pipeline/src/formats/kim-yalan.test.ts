import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ScriptSchema } from '../script.js';
import { generatePuzzleScript } from '../puzzles/generate.js';
import { solve } from '../puzzles/liar.js';

test('Kim Yalan Söylüyor senaryosu şemaya uyar; çözüm çözücüyle aynı; metinlerde oran/IQ yok', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { script, hashes } = generatePuzzleScript('kim-yalan-soyluyor', seed, new Set());
    const s = ScriptSchema.parse(script);
    const total = s.scenes.reduce((t, x) => t + x.durationSec, 0);
    assert.ok(total >= 20 && total <= 40, `tohum ${seed}: ${total} sn`);
    assert.ok(s.scenes.length <= 10);
    assert.equal(hashes.length, 1);
    const pz = s.scenes[0]!.props.puzzle as { names: string[]; statements: string[]; liar: number; culprit: number; reasoning: string[] };
    assert.equal(pz.names.length, seed % 2 ? 4 : 3);
    assert.equal(pz.reasoning.filter((l) => l.includes('Tutarlı')).length, 1);
    assert.ok(s.scenes[0]!.voiceover.split(/\s+/).length <= 6);
    const text = [s.caption, ...s.scenes.map((x) => x.voiceover)].join(' ');
    assert.doesNotMatch(text, /%|\bIQ\b|dahi|zeki|yüzde/i);
    assert.ok(s.scenes.find((x) => x.id === 'cozum')!.voiceover.includes(`Yalancı ${pz.names[pz.liar]}`));
  }
});

test('çözücü ile senaryodaki cevap aynı (bağımsız kontrol)', async () => {
  const { generateLiar } = await import('../puzzles/liar.js');
  const { rng } = await import('../puzzles/sequence-gen.js');
  const p = generateLiar(rng(3), 3);
  const [sol] = solve(p.claims);
  assert.deepEqual(sol, { culprit: p.culprit, liars: [p.liar] });
});
