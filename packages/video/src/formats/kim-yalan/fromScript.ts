import { SesliGirdi, narrationOf } from '../sesli-girdi';
import { KimYalanProps } from './props';

/** Üretim hattının senaryosu (packages/pipeline/src/formats/kim-yalan.ts) → şablon ayarları. */
export function kimYalanFromScript(input: unknown): KimYalanProps {
  const s = SesliGirdi.parse(input);
  if (s.formatId !== 'kim-yalan-soyluyor') throw new Error(`formatId "kim-yalan-soyluyor" olmalı, "${s.formatId}"`);
  const kanca = s.scenes.find((sc) => sc.id === 'kanca');
  if (!kanca) throw new Error('kanca sahnesi yok');
  const narration = narrationOf(s);
  return KimYalanProps.parse({ puzzle: kanca.props.puzzle, ...(s.voice ? { musicVolume: s.voice.musicVolume } : {}), narration, lang: s.lang, theme: s.theme, backdrop: s.backdrop });
}

/** Studio önizlemesi için örnek (tek çözümlü: suçlu ve yalancı Ayşe). */
export const KIM_YALAN_ORNEK: KimYalanProps = {
  puzzle: {
    question: 'Vazoyu kim kırdı?',
    names: ['Ali', 'Ayşe', 'Can'],
    statements: ['Ayşe kırdı.', 'Ben kırmadım.', 'Ali doğru söylüyor.'],
    liar: 1,
    culprit: 1,
    reasoning: ['Ali yalancıysa → çelişki.', 'Ayşe yalancıysa → suçlu Ayşe. Tutarlı!', 'Can yalancıysa → çelişki.'],
    thinkSec: 7,
    closing: 'Sen bildin mi? Yorumlara yaz!',
  },
  musicVolume: 0.18,
  narration: {},
};
