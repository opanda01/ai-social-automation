import type { Script } from '../script.js';
import { buildGeriSayimScript } from '../formats/geri-sayim.js';
import { buildKimYalanScript } from '../formats/kim-yalan.js';
import { generateLiar } from './liar.js';
import { generateSequence, rng, type PuzzleLang } from './sequence-gen.js';
import { generateFruit, generateMatch } from './visual-gen.js';

/** seen: daha önce üretilen bulmacaların hash'leri (puzzle_seen tablosu) → aynı bulmaca tekrar çıkmaz. */

export interface GeneratedPuzzleScript {
  script: Script;
  /** Bu videodaki bulmacaların kimlikleri (kaydedilir). */
  hashes: string[];
}

export function generatePuzzleScript(formatId: string, seed: number, seen: ReadonlySet<string>, lang: PuzzleLang = 'tr'): GeneratedPuzzleScript {
  const r = rng(seed);
  switch (formatId) {
    case 'geri-sayim': {
      // Each round is a different kind: fruit equation, matchstick fix, number sequence
      const puzzles = [generateFruit(r, seen, lang), generateMatch(r, seen, lang), generateSequence('zor', r, seen, lang)] as const;
      return { script: buildGeriSayimScript(puzzles, r, lang), hashes: puzzles.map((p) => p.hash) };
    }
    case 'kim-yalan-soyluyor': {
      // 3 ve 4 kişilik bulmacalar dönüşümlü (tohuma göre)
      const p = generateLiar(r, seed % 2 ? 4 : 3, seen, lang);
      return { script: buildKimYalanScript(p, r, lang), hashes: [p.hash] };
    }
    default:
      throw new Error(`"${formatId}" kodla üretilen bir format değil`);
  }
}
