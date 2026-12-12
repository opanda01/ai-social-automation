import { z } from 'zod';
import { ScriptSchema, type Script } from '../script.js';

/**
 * Hikâye Anlatımı (psikoloji, şablon `psy-story`), docs/video-tasarim-plani.md §10.1.
 * Burada iki şema var:
 *  - HikayeScript: render'a giren son senaryo (ScriptSchema + format kuralları). Video paketi de bunu kullanır.
 *  - HikayeDraft: Claude'un doldurduğu taslak. Süre ve sahne zamanlarını model değil kod hesaplar.
 */

export const FORMAT_ID = 'hikaye-anlatimi';
export const STORY_COMPONENTS = ['story-cover', 'story-scene', 'story-lesson', 'story-question'] as const;
export type StoryComponent = (typeof STORY_COMPONENTS)[number];

/**
 * Çizim sahneleri (scene.props.art). "yazi" her hikâyede çalışan genel çizimdir;
 * diğerleri İskender & Diyojen setidir. Yeni hikâyeye özel çizim gelene kadar üretilen senaryolar "yazi" kullanır.
 */
export const ARTS = ['yazi', 'kapak', 'korint', 'fici', 'teklif', 'golge', 'cekil'] as const;
export type Art = (typeof ARTS)[number];

/**
 * Sahne Kutusu: anlatılan olayı gösteren, kodla çizilen sahne tarifi (960×820 çizim alanı).
 * Öğeler sırayla "kalemle çizilir". `ic`: ana öğenin içindeki öğeler (gemideki denizci, adadaki siren).
 * Varsayılanlar video tarafında uygulanır (x=480, y=600, ölçek=1).
 */
export const OGE_TIPLERI = ['deniz', 'gunes', 'bulut', 'firtina', 'dag', 'gemi', 'ada', 'kayalik', 'tahta', 'siren', 'denizci', 'notalar', 'marti', 'balik',
  // Kara ve iç mekân (Arşimet, Marcus, Midas, Pirus, Seneca)
  'zemin', 'kuvet', 'masa', 'cadir', 'kandil', 'defter', 'ayna', 'raf', 'agac', 'nehir', 'harita', 'bayrak', 'ekmek', 'kadeh', 'elma', 'kalkan', 'tac', 'kumsaati', 'parsomen',
  // Mit mi Gerçek mi
  'beyin', 'klaket', 'kitap', 'pasta', 'miknatis', 'kalp', 'goz', 'kulak', 'el', 'takvim'] as const;
export const OgeTemelSchema = z.object({
  t: z.enum(OGE_TIPLERI),
  x: z.number().min(-300).max(1300).optional(),
  y: z.number().min(-300).max(1200).optional(),
  s: z.number().min(0.2).max(4).optional(),
  flip: z.boolean().optional(),
  /** deniz: dalga yüksekliği çarpanı (1 = sakin, 2-3 = fırtına). */
  dalga: z.number().min(0.5).max(3).optional(),
  /** gemi: ek sallanma (derece). */
  sallan: z.number().min(0).max(8).optional(),
  /** siren: havada, gemiye doğru yaklaşıyor. */
  ucus: z.boolean().optional(),
  poz: z.enum(['dik', 'isaret', 'balmumu', 'ip', 'korku', 'cabala', 'bas', 'kollar', 'uzat', 'yaz', 'tut', 'yika']).optional(),
  yuz: z.enum(['sakin', 'ciddi', 'agir', 'korku', 'sevinc', 'uzgun', 'ofke']).optional(),
  bagli: z.boolean().optional(),
  sakal: z.boolean().optional(),
  renk: z.enum(['bordo', 'kum', 'yesil', 'mavi', 'mor']).optional(),
  /** Altın görünüm (Midas: altına dönen eşyalar). */
  altin: z.boolean().optional(),
  /** denizci: başında taç (yesil renkte defne çelengi). */
  tacli: z.boolean().optional(),
  /** denizci: başından duman çıkar (öfke). */
  duman: z.boolean().optional(),
  /** denizci: elinde taşıdığı eşya (poz tut: yukarıda, diğer pozlarda yanda). */
  tutar: z.enum(['kumsaati', 'parsomen', 'elma', 'kalkan', 'kadeh', 'ekmek', 'tac']).optional(),
  /** kuvet: su seviyesi 0-1 (0,92 üstü taşar). kandil/defter: yanma/yazılma düzeyi. */
  dolu: z.number().min(0).max(1).optional(),
  /** takvim: yaprakta yazan gün sayısı. */
  sayi: z.number().int().min(0).max(999).optional(),
  /** gemi: kırık direk. beyin: iki yarıyı ayıran çizgi. kalp: kırık kalp. */
  kirik: z.boolean().optional(),
  yelken: z.boolean().optional(),
  /** Eğim (derece). gemi: yatma; notalar: akış yönü (0 = yukarı, + saat yönü); tahta: dönüş. */
  egim: z.number().min(-180).max(180).optional(),
});
export const SahneOgeSchema = OgeTemelSchema.extend({ ic: z.array(OgeTemelSchema).max(6).optional() });
export const KameraSchema = z.object({ x: z.number().min(0).max(960), y: z.number().min(0).max(820), zoom: z.number().min(1).max(2.2) });
/**
 * Plan: sahne içinde `at` saniyesinde başlayan görsel değişim (kamera kesmesi, yeni öğe, öğe değişikliği).
 * `degistir`: i = üst düzey öğe sırası, j = o öğenin `ic` sırası (yoksa öğenin kendisi); verilen alanlar üzerine yazılır.
 * Plan §2.2: her 2-2,5 sn'de bir görsel değişim.
 */
export const PlanSchema = z.object({
  at: z.number().min(0).max(15),
  kamera: KameraSchema.optional(),
  ekle: z.array(SahneOgeSchema).max(4).optional(),
  degistir: z
    .array(OgeTemelSchema.omit({ t: true }).extend({ i: z.number().int().min(0).max(11), j: z.number().int().min(0).max(5).optional() }))
    .max(6)
    .optional(),
});
export const SahneSchema = z.object({
  ogeler: z.array(SahneOgeSchema).min(1).max(12),
  /** Yakınlık: (x, y) çizim alanının ortasına gelir. Yoksa genel plan. */
  kamera: KameraSchema.optional(),
  /** İsteğe bağlı plan değişimleri (eski senaryolarda yok). `at` artan sırada olmalı. */
  planlar: z.array(PlanSchema).max(6).optional(),
});
export type SahnePlan = z.infer<typeof PlanSchema>;
export type SahneOge = z.infer<typeof SahneOgeSchema>;
export type Sahne = z.infer<typeof SahneSchema>;

export const CoverProps = z.object({
  title: z.string().max(28),
  kicker: z.string().max(30).optional(),
  art: z.enum(ARTS).default('yazi'),
  artBrief: z.string().optional(),
  sahne: SahneSchema.optional(),
});
export const SceneProps = z.object({
  art: z.enum(ARTS).default('yazi'),
  sahne: SahneSchema.optional(),
  /** Çizer / görsel adımı için sahne tarifi. */
  artBrief: z.string().optional(),
  /** Ekranda parşömen balonunda görünen söz (seslendirmede geçen sözün aynısı). */
  quote: z.string().max(60).optional(),
  speaker: z.string().max(20).optional(),
});
/** Ders sahnesi görseli: terazi (genel) ya da konuya özel ikon. */
export const LESSON_ICONS = ['terazi', 'kilit'] as const;
export const LessonProps = z.object({
  concept: z.string().max(40),
  finding: z.string().max(70),
  source: z.string().max(50),
  /** Small heading above the concept; default: the psychology label. */
  label: z.string().max(30).optional(),
  icon: z.enum(LESSON_ICONS).optional(),
  /** When present the lesson is shown as a drawing: only the concept name is written on screen. */
  sahne: SahneSchema.optional(),
});
export const QuestionProps = z.object({
  options: z.tuple([z.string().max(28), z.string().max(28)]),
  loopArt: z.enum(ARTS).default('yazi'),
  loopSahne: SahneSchema.optional(),
  /** Drawing under the two options. */
  sahne: SahneSchema.optional(),
});
export type CoverProps = z.infer<typeof CoverProps>;
export type SceneProps = z.infer<typeof SceneProps>;
export type LessonProps = z.infer<typeof LessonProps>;
export type QuestionProps = z.infer<typeof QuestionProps>;

export function sceneProps(c: StoryComponent) {
  return { 'story-cover': CoverProps, 'story-scene': SceneProps, 'story-lesson': LessonProps, 'story-question': QuestionProps }[c];
}

/** Render'a giren senaryo: ScriptSchema + bu formatın kuralları. */
export const HikayeScript = ScriptSchema.superRefine((s, ctx) => {
  if (s.formatId !== FORMAT_ID) ctx.addIssue({ code: 'custom', message: `formatId must be "${FORMAT_ID}", got "${s.formatId}"` });
  const total = s.scenes.reduce((t, sc) => t + sc.durationSec, 0);
  if (total < 30 || total > 40) ctx.addIssue({ code: 'custom', message: `Story format must be 30-40 s, got ${total.toFixed(1)} s` });

  let cursor = 0;
  s.scenes.forEach((sc, i) => {
    if (Math.abs(sc.startSec - cursor) > 0.05) ctx.addIssue({ code: 'custom', path: ['scenes', i, 'startSec'], message: `${sc.id}: startSec must be ${cursor.toFixed(2)}` });
    cursor += sc.durationSec;
    if (!(STORY_COMPONENTS as readonly string[]).includes(sc.component)) {
      ctx.addIssue({ code: 'custom', path: ['scenes', i, 'component'], message: `${sc.id}: unknown component "${sc.component}"` });
      return;
    }
    const r = sceneProps(sc.component as StoryComponent).safeParse(sc.props);
    if (!r.success) ctx.addIssue({ code: 'custom', path: ['scenes', i, 'props'], message: `${sc.id}: ${r.error.issues.map((x) => `${x.path.join('.')} ${x.message}`).join('; ')}` });
    if (sc.onScreenText && sc.onScreenText.split(/\s+/).length > 7) ctx.addIssue({ code: 'custom', message: `${sc.id}: on-screen text is longer than 7 words` });
  });

  if (s.scenes[0]?.component !== 'story-cover') ctx.addIssue({ code: 'custom', message: 'The first scene must be story-cover (cover frame)' });
  if (s.scenes.at(-1)?.component !== 'story-question') ctx.addIssue({ code: 'custom', message: 'The last scene must be story-question (question to the viewer)' });
  if (!s.scenes.some((sc) => sc.component === 'story-lesson')) ctx.addIssue({ code: 'custom', message: 'The psychology link scene (story-lesson) is missing' });
  if (!s.claims.some((c) => /doi\.org\//.test(c.sourceUrl))) ctx.addIssue({ code: 'custom', message: 'A psychology claim needs at least one DOI source' });
});

/* ------------------------------ Claude taslağı ------------------------------ */

const HOOK_TYPES = ScriptSchema.shape.hookType.options;
const id = z.string().describe('Kısa sahne kimliği, küçük harf ve tire: ör. "kanca", "donum"');
const voiceover = z.string().describe('Seslendirme metni (Türkçe, konuşma dili)');
const onScreen = z.string().max(40).describe('Ekran metni, en fazla 7 kelime');
const artBrief = z.string().max(160).describe('Çizerin çizeceği sahnenin tek cümlelik tarifi (sade çizgi karakterler, eski kâğıt)');

const DraftScene = z.discriminatedUnion('component', [
  z.object({
    component: z.literal('story-cover'),
    id,
    voiceover: voiceover.describe('Kanca: en fazla 6 kelime, cevabı vermeden merak uyandırır'),
    title: z.string().max(28).describe('Kapak başlığı, 2-4 kelime'),
    kicker: z.string().max(30).describe('Başlığın üstündeki küçük satır'),
    artBrief,
    sahne: SahneSchema.optional().describe("artBrief'in kodla çizilen hâli (Sahne Kutusu); yoksa genel parşömen çizimi"),
  }),
  z.object({
    component: z.literal('story-scene'),
    id,
    voiceover,
    onScreenText: onScreen.optional(),
    artBrief,
    sahne: SahneSchema.optional().describe("artBrief'in kodla çizilen hâli (Sahne Kutusu); yoksa genel parşömen çizimi"),
    quote: z.string().max(60).optional().describe('Seslendirmede geçen sözün birebir aynısı; söz yoksa boş bırak'),
    speaker: z.string().max(20).optional(),
  }),
  z.object({
    component: z.literal('story-lesson'),
    id,
    voiceover,
    concept: z.string().max(40).describe('Psikoloji kavramının Türkçe adı'),
    finding: z.string().max(70).describe('Bulgu, tek cümle, abartısız'),
    source: z.string().max(50).describe('Kısa kaynak: "Yazar ve ark., yıl · dergi kısaltması"'),
    icon: z.enum(LESSON_ICONS).optional().describe('Ders görseli; yoksa terazi'),
    sahne: SahneSchema.optional().describe('Dersi anlatan çizim; varsa ekrana yalnızca kavram adı ve resim gelir'),
  }),
  z.object({
    component: z.literal('story-question'),
    id,
    voiceover,
    onScreenText: onScreen,
    options: z.array(z.string().max(28)).length(2).describe('İki kısa seçenek (A ve B)'),
    sahne: SahneSchema.optional().describe('Seçeneklerin altında duran çizim'),
  }),
]);

export const HikayeDraft = z.object({
  title: z.string().describe('İç başlık'),
  hookType: z.enum(HOOK_TYPES),
  singleIdea: z.string().describe('Videonun tek cümlelik fikri'),
  scenes: z.array(DraftScene).min(6).max(9),
  closing: z.string().describe('Kapanış sorusu'),
  claims: z
    .array(
      z.object({
        kind: z.enum(['rivayet', 'hakemli']),
        text: z.string().describe('Desteklenen iddia'),
        sourceUrl: z.string().describe('Rivayet: birincil kaynağın çevrimiçi metni. Hakemli: https://doi.org/... biçiminde DOI'),
        sourceTitle: z.string().describe('Tam künye'),
      }),
    )
    .min(2),
  caption: z.string().max(2200),
  hashtags: z.array(z.string()).max(5),
});
export type HikayeDraft = z.infer<typeof HikayeDraft>;

/* ------------------------------ Taslak → senaryo ------------------------------ */

/** TTS gelene kadar süre tahmini (Türkçe anlatım ≈ 2,9 kelime/sn + sahne sonu nefesi). Adım 3'te gerçek süre yazılır. */
export const WORDS_PER_SEC = 2.9;
export function estimateSec(text: string, pause = 0.35): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.round((words / WORDS_PER_SEC + pause) * 10) / 10;
}

export function draftToScript(d: HikayeDraft): Script {
  let cursor = 0;
  const first = d.scenes[0];
  const coverSahne = first?.component === 'story-cover' ? first.sahne : undefined;
  const scenes = d.scenes.map((sc, i) => {
    // Kanca sahnesi 2,5 sn sınırına sıkıştırılır (ScriptSchema); uzun kanca kontrolde ayrıca yakalanır
    const durationSec = i === 0 ? Math.min(2.5, estimateSec(sc.voiceover, 0.2)) : estimateSec(sc.voiceover);
    const base = { id: sc.id, component: sc.component, startSec: Math.round(cursor * 10) / 10, durationSec, voiceover: sc.voiceover, aiGenerated: false };
    cursor += durationSec;
    switch (sc.component) {
      case 'story-cover':
        return { ...base, onScreenText: sc.title, props: { title: sc.title, kicker: sc.kicker, art: 'yazi', artBrief: sc.artBrief, sahne: sc.sahne } };
      case 'story-scene':
        return { ...base, onScreenText: sc.onScreenText, props: { art: 'yazi', artBrief: sc.artBrief, sahne: sc.sahne, quote: sc.quote || undefined, speaker: sc.speaker || undefined } };
      case 'story-lesson':
        return { ...base, props: { concept: sc.concept, finding: sc.finding, source: sc.source, icon: sc.icon, sahne: sc.sahne } };
      case 'story-question':
        return { ...base, onScreenText: sc.onScreenText, props: { options: [sc.options[0], sc.options[1]], loopArt: 'yazi', loopSahne: coverSahne, sahne: sc.sahne } };
    }
  });
  return {
    formatId: FORMAT_ID,
    title: d.title,
    hookType: d.hookType,
    hookText: d.scenes[0]?.voiceover ?? '',
    singleIdea: d.singleIdea,
    scenes,
    closing: d.closing,
    claims: d.claims.map(({ text, sourceUrl, sourceTitle }) => ({ text, sourceUrl, sourceTitle })),
    caption: d.caption,
    hashtags: d.hashtags,
  } as Script;
}

/** Taslağın kod tarafındaki ek kontrolleri (şemaya sığmayan kurallar). Boş dizi = sorun yok. */
export function draftIssues(d: HikayeDraft): string[] {
  const issues: string[] = [];
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const hook = d.scenes[0];
  if (hook && words(hook.voiceover) > 6) issues.push(`Hook has ${words(hook.voiceover)} words; at most 6 (2.5 s)`);
  for (const sc of d.scenes) {
    if (sc.component === 'story-scene' && sc.quote && !sc.voiceover.includes(sc.quote.replace(/[.!?]+$/, ''))) {
      issues.push(`${sc.id}: the quote in the bubble is not spoken verbatim in the voice-over`);
    }
  }
  if (!d.claims.some((c) => c.kind === 'hakemli' && /doi\.org\//.test(c.sourceUrl))) issues.push('A peer-reviewed source must be a doi.org link');
  return issues;
}
