import { LangContext, STRINGS, useStrings } from '../../strings';
import React from 'react';
import { Backdrop } from '../../components/Backdrop';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Script } from '@ro/pipeline/script';
import { FPS, SAFE } from '../../layout';
import { storyTheme as P, theme as KOYU, storyThemeVars } from '../../themes/psikoloji';
import { SahneArt } from '../hikaye-anlatimi/Sahne';
import type { Sahne } from '../hikaye-anlatimi/props';
import { Altyazi } from '../../components/Altyazi';
import { estimateWords } from '../hikaye-anlatimi/props';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
type Scene = Script['scenes'][number];
/** Senaryoda çizim varsa eski kâğıt stili (Sahne Kutusu); yoksa koyu kart stili. */
const KAGIT = { ...KOYU, bg: P.paper, text: P.ink, accent: P.accent, secondary: P.inkSoft, font: P.body };
const sahneOf = (sc: Scene) => (sc.props as { sahne?: Sahne }).sahne;
const Tema = React.createContext<{ T: typeof KAGIT | typeof KOYU; cizim: boolean }>({ T: KOYU, cizim: false });
const VERDICT_COLOR: Record<string, string> = { MİT: KOYU.accent, GERÇEK: '#3DD9A4', 'YARI GERÇEK': KOYU.secondary };

/** Zaman çizelgesi: sahne zamanları senaryodan (seslendirmede gerçek süreyle güncellenir). Sonda 0,6 sn bekleme. */
export function mythTimeline(p: Script) {
  const scenes = p.scenes.map((sc) => ({ from: Math.round(sc.startSec * FPS), dur: Math.max(1, Math.round(sc.durationSec * FPS)) }));
  const last = scenes.at(-1)!;
  return { scenes, total: last.from + last.dur + Math.round(0.6 * FPS) };
}

/**
 * Mit mi Gerçek mi (psy-myth), §3.1-3.2. Bileşenler: mit kartı, MythStamp (damga), SourceChip (kaynak etiketi), ConceptLabel.
 * Kapak karesi: mit kartı + büyük "?" damgası.
 */
export const PsyMyth: React.FC<Script> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = mythTimeline(p);
  const sec = frame / fps;
  const words = p.scenes.map((sc) => sc.words ?? estimateWords(sc.voiceover, sc.startSec, sc.durationSec));
  const musicVolume = p.voice?.musicVolume ?? 0.2;
  const myth = String(p.scenes[0]!.props.myth ?? '');
  const verdictIdx = p.scenes.findIndex((sc) => sc.component === 'myth-verdict');
  const verdictScene = p.scenes[verdictIdx];
  const verdictFrom = verdictIdx >= 0 ? t.scenes[verdictIdx]!.from : Infinity;
  const curIdx = t.scenes.reduce((acc, s, i) => (frame >= s.from ? i : acc), 0);
  const cur = p.scenes[curIdx]!;
  const cizim = p.scenes.some(sahneOf);
  const T = cizim ? KAGIT : KOYU;
  const sahne = sahneOf(cur);

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
    <Tema.Provider value={{ T, cizim }}>
    <AbsoluteFill style={{ ...storyThemeVars(p.theme), background: T.bg, color: T.text, fontFamily: T.font }}>
      <Backdrop backdrop={p.backdrop} bg={T.bg} />
      <Audio src={staticFile('sfx/psy-mit-dongu.wav')} loop volume={(f) => musicVolume * interpolate(f, [0, 8, t.total - 20, t.total - 1], [0.6, 1, 1, 0], clamp)} />
      {p.scenes.map((sc, i) => (
        <Sequence key={sc.id} from={t.scenes[i]!.from} durationInFrames={t.scenes[i]!.dur} layout="none">
          {sc.component === 'myth-verdict' && <Audio src={staticFile('sfx/psy-damga.wav')} volume={0.9} />}
          {sc.audio && <Audio src={staticFile(sc.audio.src)} />}
        </Sequence>
      ))}

      <div style={{ position: 'absolute', top: SAFE.top + 10, left: SAFE.left, fontSize: 38, fontWeight: 700, letterSpacing: 4, color: T.secondary }}>{STRINGS[p.lang ?? 'tr'].mythOrFact}</div>
      {sahne && (
        <div style={{ position: 'absolute', top: 480, left: 0, width: 1080, height: 760 }}>
          <SahneArt key={cur.id} sahne={sahne} f={frame - t.scenes[curIdx]!.from} dur={t.scenes[curIdx]!.dur} fps={fps} />
        </div>
      )}
      <MythCard text={myth} dim={frame >= verdictFrom} />
      <Stamp
        frame={frame}
        fps={fps}
        from={verdictFrom}
        verdict={verdictScene ? String(verdictScene.props.verdict) : null}
      />

      <SceneBody sc={cur} frame={frame - t.scenes[curIdx]!.from} fps={fps} />
      <Altyazi words={cizim ? words.slice(1) : words} t={sec} font={T.font} color={T.text} accent={T.accent} top={cizim ? 1400 : 1290} size={cizim ? 50 : 58} />
    </AbsoluteFill>
    </Tema.Provider>
    </LangContext.Provider>
  );
};

const CARD = { top: SAFE.top + 90, height: 330 };
const CARD_CIZIM = { top: SAFE.top + 75, height: 230 };
const useCard = () => (React.useContext(Tema).cizim ? CARD_CIZIM : CARD);

const MythCard: React.FC<{ text: string; dim: boolean }> = ({ text, dim }) => {
  const { cizim } = React.useContext(Tema);
  const kart = useCard();
  return (
  <div
    style={{
      position: 'absolute',
      top: kart.top,
      left: SAFE.left,
      right: SAFE.right,
      minHeight: kart.height,
      boxSizing: 'border-box',
      padding: cizim ? '28px 40px' : '44px 50px',
      borderRadius: 36,
      background: cizim ? P.card : '#1E2130',
      border: cizim ? `4px solid ${P.ink}` : '3px solid #2D3145',
      zIndex: 1,
      display: 'flex',
      alignItems: 'center',
      fontSize: cizim ? 54 : 66,
      fontWeight: 700,
      lineHeight: 1.15,
      opacity: dim ? 0.55 : 1,
    }}
  >
    “{text}”
  </div>
  );
};

/** MythStamp: hüküm anında açılı damga; öncesinde (kapak dahil) soru işareti rozeti. */
const Stamp: React.FC<{ frame: number; fps: number; from: number; verdict: string | null }> = ({ frame, fps, from, verdict }) => {
  const strings = useStrings();
  const { T, cizim } = React.useContext(Tema);
  const CARD = useCard();
  if (frame < from || !verdict) {
    return (
      <div style={{ position: 'absolute', zIndex: 2, top: CARD.top + CARD.height - 70, right: SAFE.right + 30, width: 140, height: 140, borderRadius: 70, background: T.secondary, color: T.bg, fontSize: 100, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        ?
      </div>
    );
  }
  const s = spring({ frame: frame - from, fps, config: { damping: 9, stiffness: 220 } });
  const color = cizim && verdict === 'MİT' ? P.accent : (VERDICT_COLOR[verdict] ?? T.accent);
  return (
    <div
      style={{
        position: 'absolute',
        top: CARD.top + CARD.height - 30, // kartın alt kenarında: mit cümlesi okunur kalır
        zIndex: 2,
        left: 0,
        right: 0,
        display: 'flex',
        justifyContent: 'center',
        transform: `rotate(-10deg) scale(${2.2 - 1.2 * s})`,
        opacity: Math.min(1, s * 1.5),
      }}
    >
      <div style={{ padding: '14px 46px', border: `10px solid ${color}`, borderRadius: 22, color, fontSize: cizim ? 90 : 120, fontWeight: 700, letterSpacing: 6, background: cizim ? `color-mix(in srgb, ${P.card} 92%, transparent)` : 'rgba(20,22,31,0.82)' }}>{strings.verdicts[verdict] ?? verdict}</div>
    </div>
  );
};

const MID = 700;

const SceneBody: React.FC<{ sc: Scene; frame: number; fps: number }> = ({ sc, frame, fps }) => {
  const strings = useStrings();
  const { T, cizim } = React.useContext(Tema);
  const s = spring({ frame, fps, config: { damping: 14 } });
  const props = sc.props as Record<string, string | undefined>;
  const top = cizim ? 1155 : MID;
  const buyuk = (px: number) => (cizim ? 44 : px);
  const box: React.CSSProperties = { position: 'absolute', top, left: SAFE.left, right: SAFE.right, opacity: s, transform: `translateY(${(1 - s) * 30}px)` };
  switch (sc.component) {
    case 'myth-claim':
      // Cover frame: the hook question is fully visible from the first frame
      return cizim ? <div style={{ position: 'absolute', top, left: SAFE.left, right: SAFE.right, textAlign: 'center', color: T.accent, fontSize: 80, fontWeight: 700, lineHeight: 1.15 }}>{sc.voiceover}</div> : null;
    case 'myth-why':
      return sc.onScreenText && !cizim ? (
        <div style={box}>
          <ConceptLabel text={strings.whyBelieve} />
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.15 }}>{sc.onScreenText}</div>
        </div>
      ) : null;
    case 'myth-evidence':
      // Drawn videos skip the evidence box: the subtitles already say it and the caption carries the source
      return cizim ? null : (
        <div style={box}>
          <ConceptLabel text={strings.research} />
          <div style={{ fontSize: buyuk(56), fontWeight: 700, lineHeight: 1.2 }}>{props.finding}</div>
          <SourceChip text={props.source ?? ''} />
        </div>
      );
    case 'myth-verdict':
      return (
        <div style={{ ...box, top: cizim ? top : MID + 150 }}>
          <ConceptLabel text={strings.theTruth} />
          <div style={{ fontSize: buyuk(60), fontWeight: 700, lineHeight: 1.18 }}>{props.truth}</div>
        </div>
      );
    case 'myth-question':
      return (
        <div style={{ ...box, top: cizim ? top : MID + 60, textAlign: 'center' }}>
          <div style={{ fontSize: buyuk(72), fontWeight: 700, color: T.accent, lineHeight: 1.15 }}>{sc.onScreenText}</div>
          <div style={{ fontSize: 40, fontWeight: 500, color: T.secondary, marginTop: 20 }}>Yorumlara yaz</div>
        </div>
      );
    default:
      return null;
  }
};

const ConceptLabel: React.FC<{ text: string }> = ({ text }) => {
  const { T, cizim } = React.useContext(Tema);
  return <div style={{ display: 'inline-block', fontSize: 32, fontWeight: 700, letterSpacing: 3, color: T.bg, background: T.accent, padding: '8px 20px', borderRadius: 10, marginBottom: cizim ? 12 : 22 }}>{text}</div>;
};

const SourceChip: React.FC<{ text: string }> = ({ text }) => {
  const { T, cizim } = React.useContext(Tema);
  return <div style={{ display: 'inline-block', marginTop: cizim ? 12 : 28, padding: '10px 24px', borderRadius: 999, border: `3px solid ${T.secondary}`, color: T.secondary, fontSize: 32, fontWeight: 500 }}>Kaynak: {text}</div>;
};
