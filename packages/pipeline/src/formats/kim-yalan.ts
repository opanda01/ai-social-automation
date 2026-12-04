import type { Script } from '../script.js';
import type { LiarPuzzle } from '../puzzles/liar.js';
import type { PuzzleLang } from '../puzzles/sequence-gen.js';

/**
 * Kim Yalan Söylüyor (mantık bulmacaları, şablon puzzle-detective). Yol haritası Faz 6.5.
 * Akış: kanca → ifadeler (kişi başı bir sahne) → düşünme süresi (sayım) → çözüm → kapanış.
 * Bulmaca kanca sahnesinin props'unda; video kendi zaman çizelgesini kullanır (görsel süre ve ses süresinden uzunu).
 */
export const FORMAT_ID = 'kim-yalan-soyluyor';

/** Düşünme süresi (sn): kişi sayısı arttıkça uzar. */
export const THINK_SEC: Record<3 | 4, number> = { 3: 8, 4: 10 };

/** Video zaman çizelgesiyle aynı sabitler (packages/video/src/formats/kim-yalan/props.ts). */
const T = { hook: 2.4, statement: 2.6, thinkIntro: 1.2, reveal: 1.2, reasonEach: 1.1, hold: 1.2, closing: 2.5 };

const HOOKS: Record<3 | 4, readonly string[]> = {
  3: ['Üç kişiden biri yalan söylüyor.', 'Biri yalan söylüyor. Hangisi?'],
  4: ['Dört kişiden biri yalan söylüyor.', 'Biri yalan söylüyor. Hangisi?'],
};
const THINK = ['Düşün bakalım. Süren başladı!', 'Kim yalan söylüyor? Süren başladı!', 'Kararını ver. Süre başladı!'] as const;
const CLOSINGS = ['Sen bildin mi? Yorumlara yaz!', 'İlk seferde buldun mu? Yaz bakalım!', 'Bunu kaç saniyede çözdün? Yorumlara yaz!'] as const;
const HASHTAGS = ['#bulmaca', '#mantık', '#kimyalansöylüyor', '#dedektif', '#beyinjimnastiği'];

const EN = {
  hooks: { 3: ['One of these three is lying.', 'Someone is lying. Who?'], 4: ['One of these four is lying.', 'Someone is lying. Who?'] },
  think: ['Think. Your time starts now!', 'Who is lying? Go!'],
  closings: ['Did you get it? Comment below!', 'Solved it first try? Tell us!'],
  hashtags: ['#puzzle', '#logic', '#whoislying', '#detective', '#brainteaser'],
} as const;

const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;

export function buildKimYalanScript(p: LiarPuzzle, r: () => number, lang: PuzzleLang = 'tr'): Script {
  const en = lang === 'en';
  const n = p.names.length as 3 | 4;
  const hook = pick<string>(r, (en ? EN.hooks : HOOKS)[n]);
  const think = pick<string>(r, en ? EN.think : THINK);
  const closing = pick<string>(r, en ? EN.closings : CLOSINGS);
  const thinkSec = THINK_SEC[n];
  const culprit = p.names[p.culprit]!;
  const liar = p.names[p.liar]!;
  // Ses: yalancıyı ve suçluyu söyle, doğru varsayımı açıkla (diğerleri ekranda "çelişki" satırı olarak görünür)
  const solutionVoice = en
    ? `${liar} is lying. Only then does everything add up. The culprit is ${culprit}.`
    : p.liar === p.culprit
      ? `Yalancı ${liar}. ${liar} yalan söylüyorsa her şey tutarlı. Yani suçlu da ${culprit}.`
      : `Yalancı ${liar}. ${liar} yalan söylüyorsa her şey tutarlı. Suçlu ise ${culprit}.`;

  const scenes: Script['scenes'] = [];
  let cursor = 0;
  const add = (id: string, component: string, durationSec: number, voiceover: string, props: Record<string, unknown>, onScreenText?: string) => {
    const d = Math.round(durationSec * 10) / 10;
    scenes.push({ id, component, startSec: Math.round(cursor * 10) / 10, durationSec: d, voiceover, onScreenText, props, aiGenerated: false });
    cursor += d;
  };

  const puzzle = {
    question: p.scenario.question,
    names: p.names,
    statements: p.statements,
    liar: p.liar,
    culprit: p.culprit,
    reasoning: p.reasoning,
    thinkSec,
    closing,
  };
  add('kanca', 'ky-kanca', T.hook, hook, { puzzle }, p.scenario.question);
  p.names.forEach((name, i) => add(`ifade${i + 1}`, 'ky-ifade', T.statement, `${name}: ${p.statements[i]}`, { index: i }));
  add('dusun', 'ky-dusun', T.thinkIntro + thinkSec, think, {});
  add('cozum', 'ky-cozum', T.reveal + T.reasonEach * p.reasoning.length + T.hold, solutionVoice, {});
  add('kapanis', 'ky-kapanis', T.closing, closing, {});

  return {
    formatId: FORMAT_ID,
    ...(en ? { lang } : {}),
    title: `${en ? 'Who is lying' : 'Kim Yalan Söylüyor'}: ${p.scenario.question} ${p.names.map((nm, i) => `${nm} "${p.statements[i]}"`).join(' ')}`,
    hookType: 'challenge',
    hookText: hook,
    singleIdea: en ? `Liar ${liar}, culprit ${culprit}` : `Yalancı ${liar}, suçlu ${culprit}`,
    scenes,
    closing,
    claims: [],
    caption: [
      `${hook} ${p.scenario.question}`,
      '',
      p.names.map((nm, i) => `${nm}: "${p.statements[i]}"`).join('\n'),
      '',
      ...(en
        ? ['Only one person is lying. The solution is in the video. How fast did you get it?', 'Our own puzzle, computer-checked to have a single solution.']
        : ['Yalnızca bir kişi yalan söylüyor. Çözüm videoda; sen kaç saniyede buldun?', 'Bulmaca bize ait; tek çözümü olduğu bilgisayarla kontrol edildi.', 'Seslendirme yapay zekâ ile üretildi.']),
    ].join('\n'),
    hashtags: en ? [...EN.hashtags] : HASHTAGS,
  };
}
