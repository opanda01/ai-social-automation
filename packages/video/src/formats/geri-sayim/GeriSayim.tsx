import { LangContext, STRINGS, useStrings } from '../../strings';
import React from 'react';
import { Backdrop } from '../../components/Backdrop';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { FPS, SAFE, W } from '../../layout';
import { theme, themeVars } from '../../themes/mantik-bulmacalari';
import { Supheli, Yuzler } from '../kim-yalan/Cizimler';
import { KibritTur, MeyveTur } from './Bulmacalar';
import { DIFFICULTIES, type GeriSayimProps, type Round, countdownOf, timeline } from './props';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
type TL = ReturnType<typeof timeline>;
type RoundTL = TL['rounds'][number];

/** Without a theme or backdrop every round gets its own colour, so the screen changes with the level. */
const ROUND_BG: Record<Round['difficulty'], string> = { kolay: '#0D4450', orta: '#34205F', zor: '#5A1A2C' };

const KEY = { kolay: 'easy', orta: 'medium', zor: 'hard' } as const satisfies Record<Round['difficulty'], string>;

/**
 * Akış: 3 tur (kolay → orta → zor). Her tur: tur kartı → geri sayım → cevap → adım adım çözüm.
 * İlk karede 1. bulmaca + kanca bandı görünür (kapak karesi). Sonda kapanış bandı.
 */
export const GeriSayim: React.FC<GeriSayimProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = timeline(p);

  const idx = t.rounds.reduce((acc, r, i) => (frame >= r.from ? i : acc), 0);
  const closing = frame >= t.closing.from;
  const r = p.rounds[idx]!; // şema 3 turu garanti eder
  const rt = t.rounds[idx]!;

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
    <AbsoluteFill style={{ ...themeVars(p.theme), background: !p.theme && !p.backdrop ? ROUND_BG[closing ? 'zor' : r.difficulty] : theme.bg, fontFamily: theme.font, color: theme.text }}>
      <Backdrop backdrop={p.backdrop} bg={theme.bg} />
      <SoundTrack p={p} t={t} fps={fps} />

      <CountdownBar frame={frame} rt={rt} total={countdownOf(r)} closing={closing} />
      <LevelTracker idx={idx} frame={frame} t={t} closing={closing} />

      {!closing && <RoundView key={idx} r={r} rt={rt} frame={frame} fps={fps} first={idx === 0} />}

      {/* Kanca bandı ilk karede tam görünür olmalı (kapak karesi), animasyonsuz */}
      {frame < t.rounds[0]!.countdown.from + 20 && <Banner text={STRINGS[p.lang ?? 'tr'].countdownHook} frame={frame} fps={fps} still />}
      {closing && <Yuzler adlar={OYUNCULAR} kare={frame} />}
      {closing && <ClosingView text={p.closing} frame={frame - t.closing.from} fps={fps} />}
    </AbsoluteFill>
    </LangContext.Provider>
  );
};

/* ---------------------------------- Ses ---------------------------------- */

const At: React.FC<{ from: number; src: string; volume?: number }> = ({ from, src, volume = 1 }) => (
  <Sequence from={from} durationInFrames={Math.round(FPS * 1.2)} layout="none">
    <Audio src={staticFile(`sfx/${src}`)} volume={volume} />
  </Sequence>
);

const SoundTrack: React.FC<{ p: GeriSayimProps; t: TL; fps: number }> = ({ p, t, fps }) => {
  const cues: React.ReactNode[] = [];
  t.rounds.forEach((rt, i) => {
    const r = p.rounds[i]!;
    if (i > 0) cues.push(<At key={`w${i}`} from={rt.intro.from} src="whoosh.wav" volume={0.7} />);
    const n = countdownOf(r);
    for (let s = 0; s < n; s++) {
      const last = n - s <= 3;
      cues.push(<At key={`t${i}-${s}`} from={rt.countdown.from + s * fps} src={last ? 'tick-son.wav' : 'tick.wav'} volume={last ? 0.8 : 0.55} />);
    }
    cues.push(<At key={`d${i}`} from={rt.reveal.from} src="ding.wav" volume={0.8} />);
    r.steps.forEach((_, k) => cues.push(<At key={`p${i}-${k}`} from={rt.solution.from + k * rt.solution.stepEach} src="pop.wav" volume={0.35} />));
  });
  cues.push(<At key="wc" from={t.closing.from} src="whoosh.wav" volume={0.7} />);

  // Seslendirme: kanca 0. karede, tur girişleri kart açılınca, cevaplar açılışta, kapanış bandında
  const voiceAt: Record<string, number> = { kanca: 0, kapanis: t.closing.from };
  t.rounds.forEach((rt, i) => {
    if (i > 0) voiceAt[`tur${i + 1}-soru`] = rt.intro.from;
    voiceAt[`tur${i + 1}-cevap`] = rt.reveal.from;
  });
  const talking: [number, number][] = [];
  for (const [id, n] of Object.entries(p.narration)) {
    const from = voiceAt[id];
    if (from === undefined) continue;
    talking.push([from, from + Math.ceil(n.durationSec * fps)]);
    cues.push(
      <Sequence key={`v-${id}`} from={from} durationInFrames={Math.ceil(n.durationSec * fps) + 2} layout="none">
        <Audio src={staticFile(n.src)} />
      </Sequence>,
    );
  }

  return (
    <>
      {p.musicVolume > 0 && (
        <Audio
          src={staticFile('sfx/muzik-dongu.wav')}
          loop
          volume={(f) => {
            const fade = interpolate(f, [0, 10, t.total - 20, t.total - 1], [0, 1, 1, 0], clamp);
            if (!talking.length) {
              // Sessiz sürüm: geri sayımda müzik biraz kısılır, tıklar öne çıksın
              const inCountdown = t.rounds.some((rt) => f >= rt.countdown.from && f < rt.reveal.from);
              return p.musicVolume * fade * (inCountdown ? 0.6 : 1);
            }
            // Seslendirmeli: musicVolume konuşmanın ~20 dB altına ayarlı. Konuşma yokken (sayım) müzik ~6 dB yükselir,
            // yoksa sessiz kalan sayım bölümleri videonun ortalama ses düzeyini hedefin altına çeker.
            const voice = talking.some(([a, b]) => f >= a - 3 && f < b + 3);
            return Math.min(1, p.musicVolume * fade * (voice ? 1 : 2));
          }}
        />
      )}
      {cues}
    </>
  );
};

/* --------------------------------- Görsel -------------------------------- */

const CountdownBar: React.FC<{ frame: number; rt: RoundTL; total: number; closing: boolean }> = ({ frame, rt, total, closing }) => {
  const { from, dur } = rt.countdown;
  const progress = closing ? 0 : interpolate(frame, [from, from + dur], [1, 0], clamp);
  const active = frame >= from && frame < from + dur;
  const done = frame >= rt.reveal.from;
  const remaining = Math.ceil(progress * total);
  const width = W - SAFE.left - SAFE.right;
  const color = done || closing ? theme.correct : theme.accent;
  return (
    <div style={{ position: 'absolute', top: SAFE.top + 20, left: SAFE.left, width }}>
      <div style={{ height: 22, borderRadius: 11, background: theme.track, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${progress * 100}%`, background: color, borderRadius: 11 }} />
      </div>
      <div style={{ position: 'absolute', right: 0, top: 34, fontSize: 48, fontWeight: 700, color }}>
        {done || closing ? '✓' : active ? remaining : total}
      </div>
    </div>
  );
};

/** Üstte üç rozet: geçilen turlar yeşil, mevcut tur sarı. */
const LevelTracker: React.FC<{ idx: number; frame: number; t: TL; closing: boolean }> = ({ idx, frame, t, closing }) => {
  const strings = useStrings();
  return (
  <div style={{ position: 'absolute', top: SAFE.top + 100, left: SAFE.left, display: 'flex', gap: 14 }}>
    {DIFFICULTIES.map((d, i) => {
      const passed = closing || i < idx || (i === idx && frame >= t.rounds[i]!.reveal.from);
      const current = !closing && i === idx;
      return (
        <div
          key={d}
          style={{
            padding: '10px 22px',
            borderRadius: 999,
            fontSize: 30,
            fontWeight: 700,
            letterSpacing: 1,
            background: current ? theme.accent : passed ? theme.correct : theme.panel,
            color: current || passed ? theme.bg : theme.muted,
            border: current || passed ? 'none' : `2px solid ${theme.line}`,
          }}
        >
          {passed && !current ? '✓ ' : ''}
          {strings[KEY[d]]}
        </div>
      );
    })}
  </div>
  );
};

const RoundView: React.FC<{ r: Round; rt: RoundTL; frame: number; fps: number; first: boolean }> = ({ r, rt, frame, fps, first }) => {
  const strings = useStrings();
  // Tur kartı (2. ve 3. tur): büyük zorluk yazısı, ardından bulmaca belirir
  const card = !first && frame < rt.countdown.from;
  const contentIn = first ? 1 : interpolate(frame, [rt.countdown.from - 6, rt.countdown.from + 4], [0, 1], clamp);
  const contentOut = interpolate(frame, [rt.end - 8, rt.end], [1, 0], clamp);
  const o = contentIn * contentOut;

  return (
    <>
      {card && <RoundCard label={strings[KEY[r.difficulty]]} index={DIFFICULTIES.indexOf(r.difficulty)} frame={frame - rt.intro.from} fps={fps} />}
      <div style={{ opacity: o }}>
        <div
          style={{
            position: 'absolute',
            top: SAFE.top + 190,
            left: SAFE.left,
            right: SAFE.right + 210,
            minHeight: 170,
            display: 'flex',
            alignItems: 'center',
            fontSize: 62,
            fontWeight: 700,
            lineHeight: 1.1,
          }}
        >
          {r.question}
        </div>
        <Oyuncu index={DIFFICULTIES.indexOf(r.difficulty)} frame={frame} rt={rt} />
        {r.kind === 'meyve' && <MeyveTur r={r} frame={frame} rt={rt} fps={fps} />}
        {r.kind === 'kibrit' && <KibritTur r={r} frame={frame} rt={rt} fps={fps} />}
        {r.kind === 'sequence' && <Row items={r.items} answer={r.answer} frame={frame} revealFrom={rt.reveal.from} fps={fps} />}
        {r.kind === 'sequence' && frame >= rt.solution.from && <Steps steps={r.steps} frame={frame} from={rt.solution.from} each={rt.solution.stepEach} count={r.items.length} />}
        {frame >= rt.solution.from && (
          <Caption
            text={r.explanation}
            opacity={interpolate(
              frame,
              [rt.solution.from + rt.solution.stepEach * r.steps.length, rt.solution.from + rt.solution.stepEach * r.steps.length + 8],
              [0, 1],
              clamp,
            )}
          />
        )}
      </div>
    </>
  );
};

const RoundCard: React.FC<{ label: string; index: number; frame: number; fps: number }> = ({ label, index, frame, fps }) => {
  const s = spring({ frame, fps, config: { damping: 11, stiffness: 170 } });
  const out = interpolate(frame, [fps * 0.75, fps], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: out }}>
      <div style={{ fontSize: 40, fontWeight: 500, color: theme.muted, marginBottom: 10 }}>{index + 1}. BULMACA</div>
      <div style={{ fontSize: 180, fontWeight: 700, color: theme.accent, transform: `scale(${0.5 + 0.5 * s})` }}>{label}</div>
    </AbsoluteFill>
  );
};

/** Sayılar yukarıdan aşağı inen bir merdiven: her basamak bir sayı, adımlar basamağın yanında açılır. */
const STAIR = { top: 610, height: 750, w: 290 };
const stair = (i: number, n: number) => {
  const row = STAIR.height / n;
  const h = row - 14;
  return { x: SAFE.left + (i * (W - SAFE.left - SAFE.right - STAIR.w)) / (n - 1), y: STAIR.top + i * row, h };
};

const Row: React.FC<{ items: string[]; answer: string; frame: number; revealFrom: number; fps: number }> = ({ items, answer, frame, revealFrom, fps }) => {
  const pop = spring({ frame: frame - revealFrom, fps, config: { damping: 12, stiffness: 160 } });
  return (
    <>
      {items.map((it, i) => {
        const isQ = it === '?';
        const show = isQ && frame >= revealFrom;
        const { x, y, h } = stair(i, items.length);
        // Soru basamağı nabız gibi atar
        const pulse = isQ && !show ? 1 + 0.05 * Math.sin(frame / 4) : 1;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: STAIR.w,
              height: h,
              borderRadius: 24,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: h * 0.56,
              fontWeight: 700,
              background: isQ ? (show ? theme.correct : theme.accent) : theme.panel,
              color: isQ ? theme.bg : theme.text,
              border: isQ ? 'none' : `3px solid ${theme.edge}`,
              boxShadow: `0 10px 0 ${isQ ? (show ? theme.correctShade : theme.accentShade) : theme.track}`,
              transform: `scale(${show ? 0.6 + 0.4 * pop : pulse})`,
            }}
          >
            {show ? answer : it}
          </div>
        );
      })}
    </>
  );
};

const Steps: React.FC<{ steps: string[]; frame: number; from: number; each: number; count: number }> = ({ steps, frame, from, each, count }) => (
  <>
    {steps.map((s, i) => {
      const appear = from + i * each;
      const o = interpolate(frame, [appear, appear + 6], [0, 1], clamp);
      const { x, y, h } = stair(i, count);
      const color = i === steps.length - 1 ? theme.correct : theme.accent;
      return (
        <div key={i} style={{ position: 'absolute', top: y + h / 2 - 30, left: x + STAIR.w + 18, fontSize: 52, fontWeight: 700, color, opacity: o, whiteSpace: 'nowrap', transform: `translateX(${(1 - o) * -20}px)` }}>
          ↴ {s}
        </div>
      );
    })}
  </>
);

/** Turun yüzü: önce konuşur, sayımda düşünür, cevapta sevinir. */
const Oyuncu: React.FC<{ index: number; frame: number; rt: RoundTL }> = ({ index, frame, rt }) => {
  const hal = frame >= rt.reveal.from ? 'rahat' : frame >= rt.countdown.from ? 'dusunuyor' : 'konusuyor';
  const zipla = hal === 'rahat' ? -Math.abs(Math.sin(frame / 4)) * 14 : 0;
  return (
    <div style={{ position: 'absolute', top: SAFE.top + 160, right: SAFE.right, transform: `translateY(${zipla}px)` }}>
      <Supheli ad={OYUNCULAR[index]!} hal={hal} kare={frame} sira={20 + index} boy={190} />
    </div>
  );
};
const OYUNCULAR = ['Ayşe', 'Can', 'Zeynep'];

const Caption: React.FC<{ text: string; opacity: number }> = ({ text, opacity }) => (
  <div
    style={{
      position: 'absolute',
      top: 1395,
      left: SAFE.left,
      right: SAFE.right,
      textAlign: 'center',
      fontSize: 42,
      fontWeight: 500,
      lineHeight: 1.25,
      opacity,
    }}
  >
    {text}
  </div>
);

/** Kapanış: yazı ilk karede görünür (saydamlıktan açılırsa bir an boş siyah ekran kalıyor; kontrol yakaladı). */
const ClosingView: React.FC<{ text: string; frame: number; fps: number }> = ({ text, frame, fps }) => {
  const s = spring({ frame, fps, config: { damping: 13 } });
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', padding: `0 ${SAFE.right}px 0 ${SAFE.left}px` }}>
      <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.15, textAlign: 'center', color: theme.accent, transform: `scale(${0.7 + 0.3 * s})` }}>
        {text}
      </div>
    </AbsoluteFill>
  );
};

const Banner: React.FC<{ text: string; frame: number; fps: number; still?: boolean }> = ({ text, frame, fps, still }) => {
  const s = still ? 1 : spring({ frame, fps, config: { damping: 14 } });
  return (
    <div
      style={{
        position: 'absolute',
        bottom: SAFE.bottom + 40,
        left: SAFE.left,
        right: SAFE.right,
        display: 'flex',
        justifyContent: 'center',
        transform: `translateY(${(1 - s) * 60}px)`,
        opacity: s,
      }}
    >
      <div style={{ background: theme.accent, color: theme.bg, fontWeight: 700, fontSize: 56, padding: '24px 40px', borderRadius: 20, textAlign: 'center' }}>
        {text}
      </div>
    </div>
  );
};

export const durationFor = (p: GeriSayimProps) => timeline(p).total;
export { FPS };
