import { SesliGirdi, narrationOf } from '../sesli-girdi';
import { GeriSayimProps } from './props';

/**
 * Üretim hattının senaryosu (packages/pipeline/src/formats/geri-sayim.ts) → şablon ayarları.
 * Bulmacalar kanca sahnesinin props'unda; sesler sahnelerin audio alanında (seslendirmeden sonra dolu).
 */
export function geriSayimFromScript(input: unknown): GeriSayimProps {
  const s = SesliGirdi.parse(input);
  if (s.formatId !== 'geri-sayim') throw new Error(`formatId "geri-sayim" olmalı, "${s.formatId}"`);
  const kanca = s.scenes.find((sc) => sc.id === 'kanca');
  if (!kanca) throw new Error('kanca sahnesi yok');
  const narration = narrationOf(s);
  return GeriSayimProps.parse({
    rounds: kanca.props.rounds,
    closing: kanca.props.closing ?? s.closing,
    // Seslendirildiyse müzik düzeyi seslendirme adımında hesaplanır (konuşmanın ~20 dB altı)
    ...(s.voice ? { musicVolume: s.voice.musicVolume } : {}),
    narration,
    lang: s.lang, theme: s.theme, backdrop: s.backdrop,
  });
}
