import { LangContext, STRINGS, useStrings } from '../../strings';
import React from 'react';
import { Backdrop } from '../../components/Backdrop';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { FPS, SAFE, W } from '../../layout';
import { theme, themeVars } from '../../themes/mantik-bulmacalari';
import { type KimYalanProps, timeline } from './props';
import { type Hal, Nesne, Supheli, Yuzler } from './Cizimler';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
type TL = ReturnType<typeof timeline>;

/**
 * Kim Yalan Söylüyor. Akış: kanca (soru + bant) → ifadeler tek tek → düşünme süresi (sayım çubuğu, Geri Sayım'la aynı yerde)
 * → çözüm (yalancı kırmızı, suçlu rozeti, "X yalancıysa…" satırları) → kapanış.
 */
export const KimYalan: React.FC<KimYalanProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = timeline(p);
  const z = p.puzzle;
  const closing = frame >= t.closing.from;
  const revealed = frame >= t.reveal.from;

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
    <AbsoluteFill style={{ ...themeVars(p.theme), background: theme.bg, fontFamily: theme.font, color: theme.text }}>
      <Backdrop backdrop={p.backdrop} bg={theme.bg} />
      <SoundTrack p={p} t={t} fps={fps} />
      <CountdownBar frame={frame} t={t} total={z.thinkSec} />

      {!closing && (
        <>
          <div style={{ position: 'absolute', top: SAFE.top + 110, left: SAFE.left, right: SAFE.right + 190, fontSize: 68, fontWeight: 700, lineHeight: 1.1 }}>
            {z.question}
          </div>
          <div style={{ position: 'absolute', top: SAFE.top + 275, left: SAFE.left, fontSize: 36, fontWeight: 500, color: theme.muted }}>
            {STRINGS[p.lang ?? 'tr'].onlyBefore}<span style={{ color: theme.accent }}>{STRINGS[p.lang ?? 'tr'].onePerson}</span>{STRINGS[p.lang ?? 'tr'].onlyAfter}
          </div>
          <div style={{ position: 'absolute', top: SAFE.top + 105, right: SAFE.right, transform: `rotate(${Math.sin(frame / 14) * 5}deg)` }}>
            <Nesne soru={z.question} boy={180} />
          </div>
          {z.names.map((name, i) => (
            <Card key={i} i={i} n={z.names.length} name={name} text={z.statements[i]!} frame={frame} fps={fps} t={t} liar={i === z.liar} culprit={i === z.culprit} revealed={revealed} soru={z.question} />
          ))}
          {revealed && <Reasons lines={z.reasoning} frame={frame} t={t} n={z.names.length} />}
        </>
      )}

      {frame < t.statements[0]!.from && <Banner text={STRINGS[p.lang ?? 'tr'].someoneLies} />}
      {frame >= t.thinkIntro.from && frame < t.countdown.from && <Banner text={STRINGS[p.lang ?? 'tr'].yourTime} />}
      {closing && <Yuzler adlar={z.names} kare={frame} />}
      {closing && <ClosingView text={z.closing} frame={frame - t.closing.from} fps={fps} />}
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

const SoundTrack: React.FC<{ p: KimYalanProps; t: TL; fps: number }> = ({ p, t, fps }) => {
  const cues: React.ReactNode[] = [];
  t.statements.forEach((s, i) => cues.push(<At key={`p${i}`} from={s.from} src="pop.wav" volume={0.45} />));
  for (let s = 0; s < p.puzzle.thinkSec; s++) {
    const last = p.puzzle.thinkSec - s <= 3;
    cues.push(<At key={`t${s}`} from={t.countdown.from + s * fps} src={last ? 'tick-son.wav' : 'tick.wav'} volume={last ? 0.8 : 0.55} />);
  }
  cues.push(<At key="d" from={t.reveal.from} src="ding.wav" volume={0.8} />);
  cues.push(<At key="wc" from={t.closing.from} src="whoosh.wav" volume={0.7} />);

  const voiceAt: Record<string, number> = { kanca: 0, dusun: t.thinkIntro.from, cozum: t.reveal.from, kapanis: t.closing.from };
  t.statements.forEach((s, i) => (voiceAt[`ifade${i + 1}`] = s.from));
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
          // Konuşma varken müzik alçakta (konuşmanın ~20 dB altı), yokken (sayım) ~6 dB yukarı
          volume={(f) => {
            const fade = interpolate(f, [0, 10, t.total - 20, t.total - 1], [0, 1, 1, 0], clamp);
            const voice = talking.some(([a, b]) => f >= a - 3 && f < b + 3);
            return Math.min(1, p.musicVolume * fade * (voice || !talking.length ? 1 : 2));
          }}
        />
      )}
      {cues}
    </>
  );
};

/* --------------------------------- Görsel -------------------------------- */

/** Geri Sayım'la aynı yer ve görünüm (marka işareti). Sayım öncesi dolu, sayımda boşalır, sonra yeşil ✓. */
const CountdownBar: React.FC<{ frame: number; t: TL; total: number }> = ({ frame, t, total }) => {
  const { from, dur } = t.countdown;
  const progress = interpolate(frame, [from, from + dur], [1, 0], clamp);
  const active = frame >= from && frame < from + dur;
  const done = frame >= t.reveal.from;
  const width = W - SAFE.left - SAFE.right;
  const color = done ? theme.correct : theme.accent;
  return (
    <div style={{ position: 'absolute', top: SAFE.top + 20, left: SAFE.left, width }}>
      <div style={{ height: 22, borderRadius: 11, background: theme.track, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${progress * 100}%`, background: color, borderRadius: 11 }} />
      </div>
      <div style={{ position: 'absolute', right: 0, top: 34, fontSize: 48, fontWeight: 700, color }}>{done ? '✓' : active ? Math.ceil(progress * total) : total}</div>
    </div>
  );
};

const CARD_TOP = 575;
const cardH = (n: number) => (n === 4 ? 162 : 232);
const GAP = 16;

const Card: React.FC<{
  i: number;
  n: number;
  name: string;
  text: string;
  frame: number;
  fps: number;
  t: TL;
  liar: boolean;
  culprit: boolean;
  revealed: boolean;
  soru: string;
}> = ({ i, n, name, text, frame, fps, t, liar, culprit, revealed, soru }) => {
  const strings = useStrings();
  // Şüpheli ilk kareden ekranda; cümlesi sırası gelince balonda belirir
  const { from, dur } = t.statements[i]!;
  const said = frame >= from;
  const talking = said && frame < from + Math.min(dur, FPS * 2);
  const s = spring({ frame: frame - from, fps, config: { damping: 13, stiffness: 160 } });
  const r = revealed ? spring({ frame: frame - t.reveal.from, fps, config: { damping: 12 } }) : 0;
  const h = cardH(n);
  const hal: Hal = revealed ? (liar ? 'yalanci' : 'rahat') : talking ? 'konusuyor' : frame >= t.thinkIntro.from ? 'dusunuyor' : 'bekliyor';
  const border = revealed ? (liar ? theme.wrong : theme.correct) : talking ? theme.accent : theme.line;
  const face = h - 20;
  return (
    <div style={{ position: 'absolute', top: CARD_TOP + i * (h + GAP), left: SAFE.left, right: SAFE.right, height: h, display: 'flex', alignItems: 'center', gap: 26 }}>
      <div style={{ width: face, height: face, position: 'relative', flexShrink: 0 }}>
        <Supheli ad={name} hal={hal} kare={frame} sira={i} boy={face} />
        <div style={{ position: 'absolute', bottom: -6, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
          <div style={{ padding: '2px 18px', borderRadius: 999, fontSize: 30, fontWeight: 700, background: theme.accent, color: theme.bg }}>{name}</div>
        </div>
      </div>
      <div style={{ position: 'relative', flex: 1, height: h - 36, borderRadius: 28, background: theme.card, border: `4px solid ${border}`, display: 'flex', alignItems: 'center', padding: '0 28px' }}>
        <div style={{ position: 'absolute', left: -15, top: '50%', width: 24, height: 24, marginTop: -12, background: theme.card, borderLeft: `4px solid ${border}`, borderBottom: `4px solid ${border}`, transform: 'rotate(45deg)' }} />
        {said ? (
          <div style={{ fontSize: n === 4 ? 42 : 48, fontWeight: 500, lineHeight: 1.15, opacity: s, transform: `translateX(${(1 - s) * 30}px)` }}>“{text}”</div>
        ) : (
          <div style={{ fontSize: 56, fontWeight: 700, color: theme.muted }}>…</div>
        )}
        {revealed && (
          <div style={{ position: 'absolute', right: 22, top: -22, display: 'flex', gap: 10, transform: `scale(${r})` }}>
            {culprit && <Tag text={strings.culprit} bg={theme.accent} />}
            <Tag text={liar ? strings.lie : strings.truth} bg={liar ? theme.wrong : theme.correct} />
          </div>
        )}
        {revealed && culprit && (
          <div style={{ position: 'absolute', right: 12, bottom: -18, transform: `scale(${r}) rotate(-8deg)` }}>
            <Nesne soru={soru} boy={80} />
          </div>
        )}
      </div>
    </div>
  );
};

const Tag: React.FC<{ text: string; bg: string }> = ({ text, bg }) => (
  <div style={{ padding: '6px 18px', borderRadius: 999, fontSize: 28, fontWeight: 700, letterSpacing: 1, background: bg, color: theme.bg }}>{text}</div>
);

const Reasons: React.FC<{ lines: string[]; frame: number; t: TL; n: number }> = ({ lines, frame, t, n }) => {
  const top = CARD_TOP + n * (cardH(n) + GAP) + 14;
  return (
    <div style={{ position: 'absolute', top, left: SAFE.left, right: SAFE.right, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {lines.map((l, i) => {
        const from = t.reasonsFrom + i * t.reasonEach;
        const o = interpolate(frame, [from, from + 6], [0, 1], clamp);
        const ok = /Tutarlı|Consistent/.test(l);
        return (
          <div key={i} style={{ fontSize: n === 4 ? 32 : 38, fontWeight: ok ? 700 : 500, color: ok ? theme.correct : theme.muted, opacity: o }}>
            {ok ? '✓ ' : '✗ '}
            {l}
          </div>
        );
      })}
    </div>
  );
};

const Banner: React.FC<{ text: string }> = ({ text }) => (
  <div
    style={{
      position: 'absolute',
      bottom: SAFE.bottom + 40,
      left: SAFE.left,
      right: SAFE.right,
      padding: '26px 0',
      borderRadius: 24,
      background: theme.accent,
      color: theme.bg,
      textAlign: 'center',
      fontSize: 56,
      fontWeight: 700,
      letterSpacing: 1,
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
      <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.15, textAlign: 'center', color: theme.accent, transform: `scale(${0.7 + 0.3 * s})` }}>{text}</div>
    </AbsoluteFill>
  );
};
