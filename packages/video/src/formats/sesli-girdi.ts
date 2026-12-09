import { z } from 'zod';
import { BackdropSchema } from '@ro/pipeline/script';
import { ThemeNameSchema } from '@ro/pipeline/themes';

/**
 * Kodla üretilen formatların (Geri Sayım, Kim Yalan Söylüyor) şablon girdisi: seslendirilmiş senaryonun yalnızca gereken kısmı.
 * Tam ScriptSchema kullanılmaz: seslendirmeden sonra sahne süreleri yalnızca konuşmayı içerir (sayım hariç),
 * toplam 20-40 sn kuralı burada yanlış alarm verir. Gerçek süreyi şablonun zaman çizelgesi belirler,
 * kontrolü render sonrası video ölçümü yapar (probe → checks).
 */
export const SesliGirdi = z.object({
  lang: z.enum(['tr', 'en']).optional(),
  theme: ThemeNameSchema.optional(),
  backdrop: BackdropSchema.optional(),
  formatId: z.string(),
  closing: z.string().optional(),
  scenes: z.array(
    z.object({
      id: z.string(),
      props: z.record(z.string(), z.unknown()).default({}),
      audio: z.object({ src: z.string(), durationSec: z.number().positive() }).optional(),
    }),
  ),
  voice: z.object({ musicVolume: z.number().min(0).max(1) }).optional(),
});

export function narrationOf(s: z.infer<typeof SesliGirdi>) {
  const out: Record<string, { src: string; durationSec: number }> = {};
  for (const sc of s.scenes) if (sc.audio) out[sc.id] = sc.audio;
  return out;
}
