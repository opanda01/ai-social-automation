import type { Script } from '../script.js';
import { buildGeriSayimScript } from '../formats/geri-sayim.js';
import { buildKimYalanScript } from '../formats/kim-yalan.js';
import { generateLiar } from './liar.js';
import { generateSequence, rng } from './sequence-gen.js';

/**
 * Kodla üretilen formatlar (LLM yok). Günlük iş bu formatlar için havuz ya da LLM yerine bunu çağırır.
 * seen: daha önce yayınlanan/üretilen bulmacaların hash'leri (puzzle_seen tablosu) → aynı bulmaca tekrar çıkmaz.
 */
export const CODE_FORMATS = new Set(['geri-sayim', 'kim-yalan-soyluyor']);

export interface GeneratedPuzzleScript {
  script: Script;
  /** Bu videodaki bulmacaların kimlikleri (kaydedilir). */
  hashes: string[];
}

export function generatePuzzleScript(formatId: string, seed: number, seen: ReadonlySet<string>): GeneratedPuzzleScript {
  const r = rng(seed);
  switch (formatId) {
    case 'geri-sayim': {
      const used = new Set(seen);
      const puzzles = (['kolay', 'orta', 'zor'] as const).map((d) => {
        const p = generateSequence(d, r, used);
        used.add(p.hash);
        return p;
      });
      return { script: buildGeriSayimScript(puzzles, r), hashes: puzzles.map((p) => p.hash) };
    }
    case 'kim-yalan-soyluyor': {
      // 3 ve 4 kişilik bulmacalar dönüşümlü (tohuma göre)
      const p = generateLiar(r, seed % 2 ? 4 : 3, seen);
      return { script: buildKimYalanScript(p, r), hashes: [p.hash] };
    }
    default:
      throw new Error(`"${formatId}" kodla üretilen bir format değil`);
  }
}
