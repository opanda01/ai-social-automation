import type { Script } from '../script.js';
import type { PuzzleLang, SequencePuzzle } from '../puzzles/sequence-gen.js';
import { FRUIT_NAMES, type FruitPuzzle, type MatchPuzzle, type MeyveAdi } from '../puzzles/visual-gen.js';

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

/** Countdown seconds per round; the whole video should stay between 30 and 40 s. */
export const COUNTDOWN: Record<SequencePuzzle['difficulty'], number> = { kolay: 5, orta: 6, zor: 6 };

/** Video zaman çizelgesiyle aynı sabitler (packages/video/src/formats/geri-sayim/props.ts). */
const T = { firstIntro: 1.5, intro: 1, reveal: 1.2, stepEach: 0.3, hold: 2, closing: 2.5 };

export const HOOKS = ['Üç bulmaca. Kaçını çözersin?', 'Meyve, kibrit, sayı. Hazır mısın?', 'Kolaydan zora üç bulmaca.', 'Süre dolmadan çözebilir misin?'] as const;
const ROUND_INTROS: Record<'orta' | 'zor', readonly string[]> = {
  orta: ['İkinci bulmaca, biraz daha zor.', 'Orta seviye geliyor.', 'Şimdi biraz zorlaşıyor.'],
  zor: ['Son bulmaca, en zoru.', 'Ve son tur. Dikkat!', 'Son bulmaca geliyor.'],
};
export const CLOSINGS = ['Kaçını bildin? Yorumlara yaz!', 'Kaç tanesini çözdün? Yaz bakalım!', 'Hepsini bildin mi? Yorumlara yaz!'] as const;
const HASHTAGS = ['#bulmaca', '#mantık', '#matematik', '#kibritsorusu', '#beyinjimnastiği'];

const EN = {
  hooks: ['Three puzzles. How many can you solve?', 'Fruit, matches, numbers. Ready?', 'Three puzzles, easy to hard.', 'Can you beat the clock?'],
  intros: { orta: ['Puzzle two, a bit harder.', 'Medium level coming up.'], zor: ['Last puzzle, the hardest one.', 'Final round. Focus!'] },
  closings: ['How many did you get? Comment below!', 'How many did you solve? Tell us!'],
  hashtags: ['#puzzle', '#logic', '#math', '#brainteaser', '#riddle'],
} as const;

const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;

/** Ekrandaki "+4 / ×2 / −3" sesli okunurken. */
export function speakMath(s: string, lang: PuzzleLang = 'tr'): string {
  const [times, minus, plus] = lang === 'en' ? ['times $1', 'minus $1', 'plus $1'] : ['$1 katı', 'eksi $1', 'artı $1'];
  return s.replace(/×\s?(\d+)/g, times!).replace(/−\s?(\d+)/g, minus!).replace(/\+\s?(\d+)/g, plus!);
}

type Puzzle = FruitPuzzle | MatchPuzzle | SequencePuzzle;
type Strip<T> = T extends Puzzle ? Omit<T, 'hash' | 'family'> : never;
export type GeriSayimRound = Strip<Puzzle> & { countdownSec: number };

/** The written form of a puzzle (caption, title) and its spoken answer. */
function describe(g: GeriSayimRound, lang: PuzzleLang): { question: string; spoken: string } {
  const en = lang === 'en';
  const answer = en ? 'Answer' : 'Cevap';
  if (g.kind === 'meyve') {
    const line = (m: readonly MeyveAdi[], ops: readonly string[], result: string | number) => `${FRUIT_NAMES[lang][m[0]!]} ${ops[0]} ${FRUIT_NAMES[lang][m[1]!]} ${ops[1]} ${FRUIT_NAMES[lang][m[2]!]} = ${result}`;
    const lines = [...g.satirlar.map((s) => line(s.meyveler, ['+', '+'], s.toplam)), line(g.soru.meyveler, g.soru.islemler, '?')];
    return { question: lines.join('; '), spoken: `${answer} ${g.answer}. ${en ? 'Multiply first.' : 'Önce çarpma yapılır.'}` };
  }
  if (g.kind === 'kibrit') {
    const said = g.answer.replace('−', en ? 'minus' : 'eksi').replace('+', en ? 'plus' : 'artı').replace(' = ', en ? ' equals ' : ' eşittir ');
    return { question: `${en ? 'Move one match' : 'Tek kibrit oynat'}: ${g.once}`, spoken: `${answer}: ${said}.` };
  }
  return { question: g.items.join(', '), spoken: `${answer} ${g.answer}. ${speakMath(g.explanation, lang)}` };
}

/** Üç bulmaca (kolay, orta, zor) → senaryo. r: tekrarlanabilir rastgelelik (metin kalıbı seçimi). */
export function buildGeriSayimScript(puzzles: readonly Puzzle[], r: () => number, lang: PuzzleLang = 'tr'): Script {
  const en = lang === 'en';
  if (puzzles.length !== 3 || puzzles.map((p) => p.difficulty).join() !== 'kolay,orta,zor') throw new Error('Geri Sayım: sırayla kolay, orta, zor 3 bulmaca gerekli');
  const rounds = puzzles.map((p) => {
    const { hash: _hash, family: _family, ...round } = p as Puzzle & { family?: string };
    return { ...round, countdownSec: COUNTDOWN[p.difficulty] } as GeriSayimRound;
  });
  const hook = pick<string>(r, en ? EN.hooks : HOOKS);
  const closing = pick<string>(r, en ? EN.closings : CLOSINGS);

  const scenes: Script['scenes'] = [];
  let cursor = 0;
  const add = (id: string, component: string, durationSec: number, voiceover: string, props: Record<string, unknown>, onScreenText?: string) => {
    const d = Math.round(durationSec * 10) / 10;
    scenes.push({ id, component, startSec: Math.round(cursor * 10) / 10, durationSec: d, voiceover, onScreenText, props, aiGenerated: false });
    cursor += d;
  };
  const solveSec = (g: GeriSayimRound) => g.countdownSec + T.reveal + T.stepEach * g.steps.length + T.hold;

  add('kanca', 'gs-kanca', T.firstIntro, hook, { rounds, closing }, en ? '3 PUZZLES' : '3 BULMACA');
  rounds.forEach((g, i) => {
    if (i > 0) add(`tur${i + 1}-soru`, 'gs-soru', T.intro, pick<string>(r, (en ? EN.intros : ROUND_INTROS)[g.difficulty as 'orta' | 'zor']), { round: i });
    add(`tur${i + 1}-cevap`, 'gs-cevap', solveSec(g), describe(g, lang).spoken, { round: i });
  });
  add('kapanis', 'gs-kapanis', T.closing, closing, {});

  return {
    formatId: FORMAT_ID,
    ...(en ? { lang } : {}),
    title: `${en ? 'Countdown' : 'Geri Sayım'}: ${rounds.map((g) => describe(g, lang).question).join(' · ')}`,
    hookType: 'challenge',
    hookText: hook,
    singleIdea: `${en ? 'Answers' : 'Cevaplar'} ${rounds.map((g) => g.answer).join(', ')}`,
    scenes,
    closing,
    claims: [],
    caption: [
      `${hook}`,
      '',
      rounds.map((g, i) => `${i + 1}) ${describe(g, lang).question}`).join('\n'),
      '',
      ...(en
        ? ['Answers are in the video. How many did you get in time? Comment below!', 'Our own puzzles; each one is computer-checked to have a single solution.']
        : ['Cevaplar videoda. Kaçını süre bitmeden bildin? Yorumlara yaz!', 'Bulmacalar bize ait; her birinin tek çözümü olduğu bilgisayarla kontrol edildi.', 'Seslendirme yapay zekâ ile üretildi.']),
    ].join('\n'),
    hashtags: en ? [...EN.hashtags] : HASHTAGS,
  };
}
