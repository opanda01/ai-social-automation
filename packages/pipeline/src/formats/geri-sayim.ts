import type { Script } from '../script.js';
import type { SequencePuzzle } from '../puzzles/sequence-gen.js';

/**
 * Geri Sayım (mantık bulmacaları, şablon puzzle-countdown). Yol haritası Faz 6.3-6.4.
 * LLM yok: bulmacalar koddan, metinler hazır kalıplardan (niş tonu: enerjik, oyunbaz; uydurma oran/IQ iddiası yok).
 *
 * Sahne → videodaki yer (packages/video/src/formats/geri-sayim):
 *   kanca      : 0. kare, 1. bulmaca ekranda + "3 BULMACA" bandı      props.rounds, props.closing burada
 *   turN-soru  : N. turun kartı (2. ve 3. tur)
 *   turN-cevap : sayım bitince cevap + çözüm yolu
 *   kapanis    : kapanış bandı
 * Sahne süreleri tahmindir; video kendi zaman çizelgesini kullanır (sayım + ses süresi, hangisi uzunsa).
 */
export const FORMAT_ID = 'geri-sayim';

/** Sayım süreleri (sn). YAML: 30-40 sn video (Eksik #5 düzeltmesi: 5/6/8 → 4/5/7). */
export const COUNTDOWN: Record<SequencePuzzle['difficulty'], number> = { kolay: 4, orta: 5, zor: 7 };

/** Video zaman çizelgesiyle aynı sabitler (packages/video/src/formats/geri-sayim/props.ts). */
const T = { firstIntro: 1.5, intro: 1, reveal: 1.2, stepEach: 0.3, hold: 2, closing: 2.5 };

export const HOOKS = ['Üç bulmaca. Kaçını çözersin?', 'Üç dizi, üç seviye. Hazır mısın?', 'Kolaydan zora üç bulmaca.', 'Sıradaki sayıyı bulabilir misin?'] as const;
const ROUND_INTROS: Record<'orta' | 'zor', readonly string[]> = {
  orta: ['İkinci bulmaca, biraz daha zor.', 'Orta seviye geliyor.', 'Şimdi biraz zorlaşıyor.'],
  zor: ['Son bulmaca, en zoru.', 'Ve son tur. Dikkat!', 'Son bulmaca geliyor.'],
};
export const CLOSINGS = ['Kaçını bildin? Yorumlara yaz!', 'Kaç tanesini çözdün? Yaz bakalım!', 'Hepsini bildin mi? Yorumlara yaz!'] as const;
const HASHTAGS = ['#bulmaca', '#mantık', '#matematik', '#sayıdizisi', '#beyinjimnastiği'];

const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;

/** Ekrandaki "+4 / ×2 / −3" sesli okunurken. */
export function speakMath(s: string): string {
  return s
    .replace(/×\s?(\d+)/g, '$1 katı')
    .replace(/−\s?(\d+)/g, 'eksi $1')
    .replace(/\+\s?(\d+)/g, 'artı $1');
}

export interface GeriSayimRound {
  kind: 'sequence';
  difficulty: SequencePuzzle['difficulty'];
  question: string;
  items: string[];
  answer: string;
  steps: string[];
  explanation: string;
  countdownSec: number;
}

/** Üç bulmaca (kolay, orta, zor) → senaryo. r: tekrarlanabilir rastgelelik (metin kalıbı seçimi). */
export function buildGeriSayimScript(puzzles: SequencePuzzle[], r: () => number): Script {
  if (puzzles.length !== 3 || puzzles.map((p) => p.difficulty).join() !== 'kolay,orta,zor') throw new Error('Geri Sayım: sırayla kolay, orta, zor 3 bulmaca gerekli');
  const rounds: GeriSayimRound[] = puzzles.map((p) => ({
    kind: 'sequence',
    difficulty: p.difficulty,
    question: p.question,
    items: p.items,
    answer: p.answer,
    steps: p.steps,
    explanation: p.explanation,
    countdownSec: COUNTDOWN[p.difficulty],
  }));
  const hook = pick(r, HOOKS);
  const closing = pick(r, CLOSINGS);

  const scenes: Script['scenes'] = [];
  let cursor = 0;
  const add = (id: string, component: string, durationSec: number, voiceover: string, props: Record<string, unknown>, onScreenText?: string) => {
    const d = Math.round(durationSec * 10) / 10;
    scenes.push({ id, component, startSec: Math.round(cursor * 10) / 10, durationSec: d, voiceover, onScreenText, props, aiGenerated: false });
    cursor += d;
  };
  const solveSec = (g: GeriSayimRound) => g.countdownSec + T.reveal + T.stepEach * g.steps.length + T.hold;

  add('kanca', 'gs-kanca', T.firstIntro, hook, { rounds, closing }, '3 BULMACA');
  rounds.forEach((g, i) => {
    if (i > 0) add(`tur${i + 1}-soru`, 'gs-soru', T.intro, pick(r, ROUND_INTROS[g.difficulty as 'orta' | 'zor']), { round: i });
    add(`tur${i + 1}-cevap`, 'gs-cevap', solveSec(g), `Cevap ${g.answer}. ${speakMath(g.explanation)}`, { round: i });
  });
  add('kapanis', 'gs-kapanis', T.closing, closing, {});

  const seqs = rounds.map((g) => [...g.items.slice(0, -1), g.answer].join(' '));
  return {
    formatId: FORMAT_ID,
    title: `Geri Sayım: ${seqs.join(' · ')}`,
    hookType: 'challenge',
    hookText: hook,
    singleIdea: `Cevaplar ${rounds.map((g) => g.answer).join(', ')}`,
    scenes,
    closing,
    claims: [],
    caption: [
      `${hook}`,
      '',
      rounds.map((g, i) => `${i + 1}) ${g.items.join(', ')}`).join('\n'),
      '',
      'Cevaplar videoda. Kaçını süre bitmeden bildin? Yorumlara yaz!',
      'Bulmacalar bize ait; her birinin tek çözümü olduğu bilgisayarla kontrol edildi.',
      'Seslendirme yapay zekâ ile üretildi.',
    ].join('\n'),
    hashtags: HASHTAGS,
  };
}
