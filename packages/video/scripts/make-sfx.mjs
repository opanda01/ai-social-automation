// Telifsiz ses efektlerini ve fon müziğini sıfırdan sentezler → public/sfx/*.wav
// Çalıştır: node scripts/make-sfx.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 44100;
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sfx');
mkdirSync(out, { recursive: true });

function wav(name, samples) {
  const peak = samples.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-9);
  const norm = peak > 0.95 ? 0.95 / peak : 1;
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s * norm)) * 32767), 44 + i * 2));
  writeFileSync(join(out, name), buf);
  console.log('yazıldı:', name, (samples.length / SR).toFixed(2) + ' sn');
}

const len = (s) => Math.round(s * SR);
const TAU = Math.PI * 2;
// Deterministik gürültü (her çalıştırmada aynı dosya)
let seed = 1;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

// Saat tıkı: kısa, keskin, hızlı sönen
function tick(freq) {
  const n = len(0.07);
  return Array.from({ length: n }, (_, i) => {
    const t = i / SR;
    const env = Math.exp(-t * 90);
    return env * (0.7 * Math.sin(TAU * freq * t) + 0.3 * Math.sin(TAU * freq * 2.01 * t)) + 0.15 * noise() * Math.exp(-t * 400);
  });
}

// Doğru cevap zili: iki notalı yükselen çan (C6 → G6)
function ding() {
  const n = len(1.1);
  const note = (f, start, t) => {
    const u = t - start;
    if (u < 0) return 0;
    const env = Math.min(1, u * 200) * Math.exp(-u * 4);
    return env * (Math.sin(TAU * f * u) + 0.4 * Math.sin(TAU * f * 2 * u) + 0.15 * Math.sin(TAU * f * 3.01 * u));
  };
  return Array.from({ length: n }, (_, i) => {
    const t = i / SR;
    return 0.5 * note(1046.5, 0, t) + 0.55 * note(1568, 0.09, t);
  });
}

// Geçiş "whoosh": genliği şişen, süzgeci kayan gürültü
function whoosh() {
  const n = len(0.45);
  let lp = 0;
  return Array.from({ length: n }, (_, i) => {
    const p = i / n;
    const a = 0.02 + 0.25 * Math.sin(Math.PI * p); // süzgeç açılıp kapanır
    lp += a * (noise() - lp);
    return lp * Math.sin(Math.PI * p) ** 1.5 * 2.2;
  });
}

// Adım "pop": aşağı kayan kısa ton
function pop() {
  const n = len(0.1);
  let ph = 0;
  return Array.from({ length: n }, (_, i) => {
    const t = i / SR;
    const f = 900 - 500 * (t / 0.1);
    ph += (TAU * f) / SR;
    return Math.sin(ph) * Math.exp(-t * 35);
  });
}

// Fon müziği: 8 sn'lik, sorunsuz dönen döngü. Am – F – C – G, yumuşak pad + bas + hafif ritim.
function musicLoop() {
  const bpm = 120;
  const beat = 60 / bpm; // 0,5 sn
  const chords = [
    [220.0, 261.63, 329.63], // Am
    [174.61, 220.0, 261.63], // F
    [196.0, 261.63, 329.63], // C (G altta)
    [196.0, 246.94, 293.66], // G
  ];
  const bass = [110.0, 87.31, 130.81, 98.0];
  const chordDur = 4 * beat; // 2 sn
  const total = chordDur * chords.length; // 8 sn
  const n = len(total);
  const s = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const ci = Math.floor(t / chordDur) % chords.length;
    const u = t - ci * chordDur;
    // Pad: akor geçişlerinde tık olmaması için yumuşak giriş/çıkış
    const padEnv = Math.min(1, u / 0.25) * Math.min(1, (chordDur - u) / 0.25);
    let pad = 0;
    for (const f of chords[ci]) pad += Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t + 0.5);
    s[i] += 0.11 * padEnv * pad;
    // Bas: her vuruşta yeniden çalan kısa nota
    const b = t % beat;
    s[i] += 0.32 * Math.sin(TAU * bass[ci] * t) * Math.exp(-b * 6) * Math.min(1, b * 300);
    // Yumuşak "kick": her vuruş
    const kf = 50 + 80 * Math.exp(-b * 40);
    s[i] += 0.35 * Math.sin(TAU * kf * b) * Math.exp(-b * 18);
    // Hi-hat: vuruş arası
    const h = (t + beat / 2) % beat;
    s[i] += 0.05 * noise() * Math.exp(-h * 60);
  }
  return s.map((x) => x * 0.6);
}

wav('tick.wav', tick(1200));
wav('tick-son.wav', tick(1800));
wav('ding.wav', ding());
wav('whoosh.wav', whoosh());
wav('pop.wav', pop());
wav('muzik-dongu.wav', musicLoop());

// --- Psikoloji / Hikâye Anlatımı (yalnızca bu niş; mantık hesabının sesleriyle paylaşılmaz) ---

// Sayfa çevirme: kısa, kuru kâğıt hışırtısı
function sayfa() {
  const n = len(0.32);
  let lp = 0;
  let prev = 0;
  return Array.from({ length: n }, (_, i) => {
    const p = i / n;
    lp += 0.35 * (noise() - lp);
    const hp = lp - prev; // basit yüksek geçiren: kuru, ince hışırtı
    prev = lp;
    const env = Math.sin(Math.PI * p) ** 0.8 * (1 + 0.6 * Math.sin(p * 40));
    return hp * env * 2.5;
  });
}

// Fon: lir benzeri tel sesleri (Karplus-Strong), D minör pentatonik, 8 sn kesintisiz döngü
function lirDongu() {
  const n = len(8);
  const s = new Array(n).fill(0);
  const pluck = (f, start, vol) => {
    const period = Math.round(SR / f);
    const buf = Array.from({ length: period }, () => noise());
    const st = len(start);
    for (let i = 0; i < len(2.4); i++) {
      const k = i % period;
      const v = buf[k];
      buf[k] = 0.996 * 0.5 * (buf[k] + buf[(k + 1) % period]);
      s[(st + i) % n] += v * vol; // döngü sonunu başa sarar → dikişsiz tekrar
    }
  };
  const [D, F, G, A, C, D2] = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66];
  const notes = [[D, 0], [A, 0.86], [F, 1.71], [A, 2.57], [G, 3.43], [C, 4.29], [A, 5.14], [D2, 6.0], [F, 6.86]];
  for (const [f, t] of notes) pluck(f, t, 0.5);
  for (const t of [0, 3.43]) pluck(D / 2, t, 0.35); // bas
  return s;
}

wav('psy-sayfa.wav', sayfa());
wav('psy-lir-dongu.wav', lirDongu());

// --- AI çift / Mesajlaşma (yalnızca bu niş) ---

// Mesaj sesi: kendi tasarımımız, iki notalı yumuşak "bloop" (bilinen uygulama seslerine benzemez)
function mesaj() {
  const n = len(0.22);
  return Array.from({ length: n }, (_, i) => {
    const t = i / SR;
    const f = t < 0.08 ? 660 : 990;
    const u = t < 0.08 ? t : t - 0.08;
    const env = Math.min(1, u * 300) * Math.exp(-u * 28);
    return Math.sin(TAU * f * t) * env * 0.7;
  });
}

// Fon: sıcak, hafif "ukulele" benzeri tel (Karplus-Strong) + yumuşak tık, C majör, 8 sn kesintisiz döngü
function ciftDongu() {
  const n = len(8);
  const s = new Array(n).fill(0);
  const pluck = (f, start, vol, decay = 0.994) => {
    const period = Math.round(SR / f);
    const buf = Array.from({ length: period }, () => noise());
    const st = len(start);
    for (let i = 0; i < len(1.2); i++) {
      const k = i % period;
      const v = buf[k];
      buf[k] = decay * 0.5 * (buf[k] + buf[(k + 1) % period]);
      s[(st + i) % n] += v * vol;
    }
  };
  // C – Am – F – G, her akor 2 sn, 8'lik vuruşlarla aşağı-yukarı tıngırtı
  const chords = [[261.63, 329.63, 392.0], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]];
  chords.forEach((ch, ci) => {
    for (let b = 0; b < 8; b++) {
      const t = ci * 2 + b * 0.25;
      const vol = b % 2 === 0 ? 0.28 : 0.16;
      ch.forEach((f, k) => pluck(f, t + k * 0.012, vol));
    }
    pluck(ch[0] / 2, ci * 2, 0.35, 0.996); // bas
  });
  return s;
}

wav('mesaj.wav', mesaj());
wav('cift-dongu.wav', ciftDongu());

// --- Psikoloji / Mit mi Gerçek mi (koyu lacivert ana tema; hikâye formatının lir sesinden ayrı) ---

// Damga: kısa, tok darbe (alçak sinüs düşüşü + kısa gürültü)
function damga() {
  const n = len(0.35);
  return Array.from({ length: n }, (_, i) => {
    const t = i / SR;
    const f = 140 - 80 * Math.min(1, t / 0.12);
    const body = Math.sin(TAU * f * t) * Math.exp(-t * 18);
    const hit = noise() * Math.exp(-t * 90) * 0.5;
    return (body + hit) * 0.9;
  });
}

// Fon: yumuşak synth pad + sakin arpej, A minör, 8 sn kesintisiz döngü
function mitDongu() {
  const n = len(8);
  const s = new Array(n).fill(0);
  const chords = [[220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66], [164.81, 207.65, 246.94]];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const ci = Math.floor(t / 2) % 4;
    const u = t - ci * 2;
    const env = Math.min(1, u / 0.4) * Math.min(1, (2 - u) / 0.4);
    let pad = 0;
    for (const f of chords[ci]) pad += Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * f * 2.005 * t);
    s[i] += pad * env * 0.07;
    // arpej: 8'lik notalar, akor notaları sırayla, bir oktav yukarıda
    const step = Math.floor(u / 0.25);
    const v = u - step * 0.25;
    const f = chords[ci][step % 3] * 2;
    s[i] += Math.sin(TAU * f * t) * Math.exp(-v * 9) * 0.12;
  }
  return s;
}

wav('psy-damga.wav', damga());
wav('psy-mit-dongu.wav', mitDongu());

// --- Psikoloji / Hikâye Anlatımı: giriş vurgusu ---

// Halat: 0. saniyede tok bir darbe, ardından gerilen halatın gıcırtısı (dalgalı ton + hızlı titreşim)
function halat() {
  const n = len(0.95);
  let ph = 0;
  return Array.from({ length: n }, (_, i) => {
    const t = i / SR;
    const f = 190 + 70 * Math.sin(TAU * 7 * t) + 120 * t;
    ph += (TAU * f) / SR;
    const saw = ((ph / TAU) % 1) * 2 - 1;
    const am = 0.55 + 0.45 * Math.sin(TAU * 23 * t);
    const u = t - 0.1;
    const creak = u > 0 ? saw * am * 0.35 * Math.min(1, u * 12) * Math.exp(-u * 2.2) : 0;
    const hit = Math.sin(TAU * 70 * t) * Math.exp(-t * 22) + noise() * Math.exp(-t * 120) * 0.6;
    return creak + hit * 0.9;
  });
}

wav('psy-halat.wav', halat());
