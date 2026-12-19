import { createContext, useContext } from 'react';

export type Lang = 'tr' | 'en';

/** On-screen labels of the templates. Content (scripts, puzzles) comes from props. */
export const STRINGS = {
  tr: {
    easy: 'KOLAY', medium: 'ORTA', hard: 'ZOR',
    countdownHook: '3 BULMACA · KAÇINI ÇÖZERSİN?',
    onlyBefore: 'Yalnızca ', onePerson: 'bir kişi', onlyAfter: ' yalan söylüyor.',
    moveOne: 'Yalnız 1 çöp oynat',
    someoneLies: 'BİRİ YALAN SÖYLÜYOR', yourTime: 'SÜREN BAŞLIYOR',
    culprit: 'SUÇLU', lie: 'YALAN', truth: 'DOĞRU',
    typing: 'yazıyor…', online: 'çevrimiçi',
    mythOrFact: 'MİT Mİ GERÇEK Mİ?', whyBelieve: 'NEDEN İNANIYORUZ?', research: 'ARAŞTIRMA NE DİYOR?', theTruth: 'GERÇEK ŞU',
    psychology: 'PSİKOLOJİ NE DİYOR?',
    verdicts: { MİT: 'MİT', GERÇEK: 'GERÇEK', 'YARI GERÇEK': 'YARI GERÇEK' } as Record<string, string>,
    day: 'gün',
    expectation: 'BEKLENTİ', reality: 'GERÇEK',
    cubesHook: 'KAÇ KÜP VAR?', cubesSub: 'Görünmeyenleri de say', cubesGo: 'Sütun sütun sayalım', cubesAnswer: 'Cevap', cubesAsk: 'Sen kaç dedin?',
    question: 'SORU', answer: 'CEVAP', stamp: 'DAMGA', source: 'Kaynak', quizEnd: 'Skorunu yorumlara yaz',
    stepByStep: 'ADIM ADIM', mistake: 'EN SIK HATA', checkSource: 'Resmi kaynaktan kontrol etmeyi unutma',
    drawWritten: 'yazılı cevap', drawSchool: 'okul', drawInstitution: 'kurum',
    sheetTitle: 'Ece & Mert · karakter sayfası',
    expressions: { mutlu: 'Mutlu', saskin: 'Şaşkın', sinirli: 'Sinirli', utanmis: 'Utanmış', 'goz-devirme': 'Göz devirme', gulme: 'Gülme' },
  },
  en: {
    easy: 'EASY', medium: 'MEDIUM', hard: 'HARD',
    countdownHook: '3 PUZZLES · HOW MANY CAN YOU SOLVE?',
    onlyBefore: 'Only ', onePerson: 'one person', onlyAfter: ' is lying.',
    moveOne: 'Move only 1 match',
    someoneLies: 'SOMEONE IS LYING', yourTime: 'YOUR TIME STARTS',
    culprit: 'CULPRIT', lie: 'LIE', truth: 'TRUE',
    typing: 'typing…', online: 'online',
    mythOrFact: 'MYTH OR FACT?', whyBelieve: 'WHY DO WE BELIEVE IT?', research: 'WHAT RESEARCH SAYS', theTruth: 'THE TRUTH',
    psychology: 'WHAT PSYCHOLOGY SAYS',
    verdicts: { MİT: 'MYTH', GERÇEK: 'FACT', 'YARI GERÇEK': 'HALF TRUE' } as Record<string, string>,
    day: 'days',
    expectation: 'EXPECTATION', reality: 'REALITY',
    cubesHook: 'HOW MANY CUBES?', cubesSub: 'Count the hidden ones too', cubesGo: 'Let\'s count column by column', cubesAnswer: 'Answer', cubesAsk: 'What did you say?',
    question: 'QUESTION', answer: 'ANSWER', stamp: 'STAMP', source: 'Source', quizEnd: 'Post your score in the comments',
    stepByStep: 'STEP BY STEP', mistake: 'MOST COMMON MISTAKE', checkSource: "Check the official source before you act",
    drawWritten: 'written reply', drawSchool: 'school', drawInstitution: 'office',
    sheetTitle: 'Ece & Mert · character sheet',
    expressions: { mutlu: 'Happy', saskin: 'Surprised', sinirli: 'Angry', utanmis: 'Embarrassed', 'goz-devirme': 'Eye roll', gulme: 'Laughing' },
  },
};

export const LangContext = createContext<Lang>('tr');
export const useLang = () => useContext(LangContext);
export const useStrings = () => STRINGS[useLang()];
