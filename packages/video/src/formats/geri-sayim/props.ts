import { z } from 'zod';
import { BackdropSchema } from '@ro/pipeline/script';
import { ThemeNameSchema } from '@ro/pipeline/themes';
import { sec } from '../../layout';

export const DIFFICULTIES = ['kolay', 'orta', 'zor'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Tek bir tur (bir bulmaca). Pipeline bulmacayı üretip çözücüyle doğruladıktan sonra yazar. */
export const FRUITS = ['elma', 'muz', 'cilek', 'portakal', 'uzum'] as const;

const shared = {
  difficulty: z.enum(DIFFICULTIES),
  question: z.string().max(48),
  answer: z.string(),
  steps: z.array(z.string()).default([]),
  explanation: z.string().max(70),
  countdownSec: z.number().int().min(3).max(10).optional(),
};

/** Fruit equation: three lines give the values, the fourth is the question. */
const Fruit = z.object({
  ...shared,
  kind: z.literal('meyve'),
  satirlar: z.array(z.object({ meyveler: z.array(z.enum(FRUITS)).length(3), toplam: z.number().int() })).length(3),
  soru: z.object({ meyveler: z.array(z.enum(FRUITS)).length(3), islemler: z.array(z.enum(['+', '×'])).length(2) }),
  degerler: z.partialRecord(z.enum(FRUITS), z.number().int()),
});

/** Matchsticks: "5+7=2" becomes "9-7=2" by moving one stick. */
const Match = z.object({
  ...shared,
  kind: z.literal('kibrit'),
  once: z.string().regex(/^\d[+-]\d=\d$/),
  sonra: z.string().regex(/^\d[+-]\d=\d$/),
});

const Sequence = z
  .object({
    kind: z.literal('sequence'),
    difficulty: z.enum(DIFFICULTIES),
    /** Ekranda yazan soru (≤ 7 kelime). */
    question: z.string().max(40),
    /** Dizi; son eleman "?" olmalı. */
    items: z.array(z.string()).min(5).max(7),
    answer: z.string(),
    /** Ardışık elemanlar arasındaki adımlar: items.length - 1 adet, sonuncusu cevaba giden adım. */
    steps: z.array(z.string()),
    /** Tek cümlelik açıklama. */
    explanation: z.string().max(70),
    /** Boş bırakılırsa zorluğa göre: kolay 4, orta 5, zor 7 sn (video 30-40 sn kalsın). */
    countdownSec: z.number().int().min(3).max(10).optional(),
  })
  .refine((r) => r.items[r.items.length - 1] === '?', { message: 'Dizinin son elemanı "?" olmalı' })
  .refine((r) => r.steps.length === r.items.length - 1, { message: 'steps sayısı items.length - 1 olmalı' });
export const Round = z.discriminatedUnion('kind', [Sequence, Fruit, Match]);
export type Round = z.infer<typeof Round>;

/** "Geri Sayım" formatı: kolay → orta → zor, üç tur tek videoda. */
export const GeriSayimProps = z.object({
  lang: z.enum(['tr', 'en']).optional(),
  theme: ThemeNameSchema.optional(),
  backdrop: BackdropSchema.optional(),
  rounds: z
    .array(Round)
    .length(3)
    .refine((rs) => rs.every((r, i) => r.difficulty === DIFFICULTIES[i]), {
      message: 'Turlar sırayla kolay, orta, zor olmalı',
    }),
  /** Emoji kullanma: render ortamında font desteği garanti değil. */
  closing: z.string().max(40).default('Kaçını bildin? Yorumlara yaz!'),
  /** Fon müziği ses düzeyi (0 = kapalı). */
  musicVolume: z.number().min(0).max(1).default(0.18),
  /**
   * Seslendirme (sahne kimliği → ses). Kimlikler: kanca, tur2-soru, tur3-soru, turN-cevap, kapanis.
   * Varsa ilgili bölüm, ses bitene kadar uzar (sayım ve ses üst üste binmez).
   */
  narration: z.record(z.string(), z.object({ src: z.string(), durationSec: z.number().positive() })).default({}),
});
export type GeriSayimProps = z.infer<typeof GeriSayimProps>;

const DEFAULT_COUNTDOWN: Record<Difficulty, number> = { kolay: 4, orta: 5, zor: 7 };
export const countdownOf = (r: Round) => r.countdownSec ?? DEFAULT_COUNTDOWN[r.difficulty];

/** Zaman çizelgesi (kare cinsinden). */
export function timeline(p: GeriSayimProps) {
  const intro = sec(1); // tur kartı: "KOLAY" / "ORTA" / "ZOR"
  const reveal = sec(1.2);
  const stepEach = sec(0.3);
  const hold = sec(2); // açıklama okunacak kadar kalır (sessiz videoda ses süreyi uzatmaz)

  /** Sesin bitmesi için gereken kare sayısı (+ küçük nefes payı); ses yoksa 0. */
  const voice = (id: string, pad = 0.2) => (p.narration[id] ? sec(p.narration[id]!.durationSec + pad) : 0);

  let cursor = 0;
  const rounds = p.rounds.map((r, i) => {
    // İlk turda tur kartı yerine kanca: bulmaca ilk karede ekranda, sayım 1,5 sn sonra başlar (kapak karesi)
    const introDur = i === 0 ? Math.max(sec(1.5), voice('kanca')) : Math.max(intro, voice(`tur${i + 1}-soru`));
    const from = cursor;
    const countdown = { from: from + introDur, dur: sec(countdownOf(r)) };
    const rev = { from: countdown.from + countdown.dur, dur: reveal };
    // Cevap sesi açılışta (rev.from) başlar; çözüm bölümü ses bitene kadar uzar
    const solDur = Math.max(stepEach * r.steps.length + (r.kind === 'sequence' ? hold : sec(1.8)), voice(`tur${i + 1}-cevap`, 0.4) - reveal);
    const solution = { from: rev.from + rev.dur, dur: solDur, stepEach };
    const end = solution.from + solution.dur;
    cursor = end;
    return { from, intro: { from, dur: introDur }, countdown, reveal: rev, solution, end };
  });
  const closing = { from: cursor, dur: Math.max(sec(2.5), voice('kapanis', 0.6)) };
  const total = closing.from + closing.dur;
  return { rounds, closing, total };
}
