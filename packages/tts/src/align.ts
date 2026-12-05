import { transcribe } from '@remotion/install-whisper-cpp';
import { normWord } from './normalize.js';
import { WHISPER_DIR, WHISPER_MODEL, WHISPER_VERSION } from './paths.js';

export interface Timed {
  word: string;
  start: number;
  end: number;
  /** Whisper'ın duyduğu bir kelimeyle eşleşti mi (false = zaman komşulardan tahmin). */
  matched?: boolean;
}

/** whisper.cpp ile kelime zamanları (sn). Metni zaten biliyoruz; whisper'dan yalnızca zaman alınır. */
export async function whisperWords(wav16k: string, language: 'tr' | 'en' = 'tr'): Promise<Timed[]> {
  const out = await transcribe({
    inputPath: wav16k,
    whisperPath: WHISPER_DIR,
    whisperCppVersion: WHISPER_VERSION,
    model: WHISPER_MODEL,
    modelFolder: WHISPER_DIR,
    tokenLevelTimestamps: true,
    language,
    printOutput: false,
  });
  const words: Timed[] = [];
  for (const item of out.transcription) {
    for (const tok of item.tokens) {
      if (/^\[_|^\s*$/.test(tok.text)) continue; // özel belirteçler
      const start = tok.offsets.from / 1000;
      const end = tok.offsets.to / 1000;
      const last = words.at(-1);
      // Whisper kelimeleri parça parça verir; boşlukla başlayan parça yeni kelimedir
      if (!last || tok.text.startsWith(' ')) words.push({ word: tok.text.trim(), start, end });
      else {
        last.word += tok.text;
        last.end = Math.max(last.end, end);
      }
    }
  }
  return words;
}

/**
 * Senaryodaki kelimeleri whisper kelimeleriyle sıralı eşleştirir (düzenleme mesafesi + boşluk cezası).
 * Eşleşmeyen kelimelerin zamanı komşularından, harf sayısına göre doldurulur.
 * Sonuç: senaryodaki HER kelime için zaman (altyazı ekrandaki metni gösterir, whisper'ın yazdığını değil).
 */
export function alignWords(script: string[], heard: Timed[], totalSec: number): Timed[] {
  const n = script.length;
  const m = heard.length;
  const a = script.map(normWord);
  const b = heard.map((h) => normWord(h.word));
  const GAP = 0.7;
  const sub = (i: number, j: number) => 1 - similarity(a[i]!, b[j]!);

  // DP tablosu (n+1)×(m+1)
  const cost: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j * GAP : j === 0 ? i * GAP : 0)));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) cost[i]![j] = Math.min(cost[i - 1]![j - 1]! + sub(i - 1, j - 1), cost[i - 1]![j]! + GAP, cost[i]![j - 1]! + GAP);

  // Geri izleme
  const match: (number | null)[] = new Array(n).fill(null);
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (cost[i]![j] === cost[i - 1]![j - 1]! + sub(i - 1, j - 1)) {
      if (sub(i - 1, j - 1) <= 0.6) match[i - 1] = j - 1;
      i--;
      j--;
    } else if (cost[i]![j] === cost[i - 1]![j]! + GAP) i--;
    else j--;
  }

  const out: Timed[] = script.map((w, k) => {
    const h = match[k];
    return h == null ? { word: w, start: NaN, end: NaN, matched: false } : { word: w, start: heard[h]!.start, end: heard[h]!.end, matched: true };
  });
  fillGaps(out, totalSec);
  return out;
}

/** Eşleşmeyen kelimeler: önceki ve sonraki bilinen zaman arasına harf sayısıyla yay. Zamanlar hep artan olur. */
function fillGaps(ws: Timed[], totalSec: number) {
  let k = 0;
  while (k < ws.length) {
    if (!Number.isNaN(ws[k]!.start)) {
      k++;
      continue;
    }
    let e = k;
    while (e < ws.length && Number.isNaN(ws[e]!.start)) e++;
    const from = k > 0 ? ws[k - 1]!.end : 0.05;
    const to = e < ws.length ? ws[e]!.start : totalSec - 0.05;
    const weights = ws.slice(k, e).map((w) => w.word.length + 1);
    const sum = weights.reduce((x, y) => x + y, 0);
    let t = from;
    for (let x = k; x < e; x++) {
      const d = ((to - from) * weights[x - k]!) / sum;
      ws[x]!.start = t;
      ws[x]!.end = t + d;
      t += d;
    }
    k = e;
  }
  // Monotonluk ve sınırlar
  for (let x = 0; x < ws.length; x++) {
    const w = ws[x]!;
    const prevEnd = x > 0 ? ws[x - 1]!.end : 0;
    w.start = Math.max(w.start, prevEnd);
    w.end = Math.min(Math.max(w.end, w.start + 0.08), totalSec);
  }
}

function similarity(x: string, y: string): number {
  if (!x.length && !y.length) return 1;
  const d = levenshtein(x, y);
  return 1 - d / Math.max(x.length, y.length);
}

function levenshtein(x: string, y: string): number {
  const dp = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= y.length; j++) {
      const tmp = dp[j]!;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (x[i - 1] === y[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[y.length]!;
}
