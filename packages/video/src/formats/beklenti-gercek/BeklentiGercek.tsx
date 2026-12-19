import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Nunito';
import type { Script } from '@ro/pipeline/script';
import { Altyazi } from '../../components/Altyazi';
import { Backdrop } from '../../components/Backdrop';
import { SAFE } from '../../layout';
import { LangContext, STRINGS } from '../../strings';
import { estimateWords, timeline } from '../hikaye-anlatimi/props';

const { fontFamily } = loadFont('normal', { weights: ['600', '800'], subsets: ['latin', 'latin-ext'] });
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Warm, light comedy palette. */
const T = { bg: '#FFF4E8', text: '#2B2D42', accent: '#EF476F' };
const mix = (a: string, b: string, k: number) => {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(p(a, i) * (1 - k) + p(b, i) * k).toString(16).padStart(2, '0')).join('');
};

export const beklentiTimeline = timeline;

type Face = { emoji: string; text: string };

/**
 * Expectation vs reality: hook, pairs (EXPECTATION first, then at about 42% of the scene a hard cut to REALITY with a small sound), punchline.
 * Visuals are a big emoji and a short text; no photographs or brands.
 */
export const BeklentiGercek: React.FC<Script> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const strings = STRINGS[p.lang ?? 'tr']; // this component provides the language, so it reads it itself
  const family = `${fontFamily}, system-ui, sans-serif`;
  const t = timeline(p);
  const sec = frame / fps;
  const words = p.scenes.map((sc) => sc.words ?? estimateWords(sc.voiceover, sc.startSec, sc.durationSec));
  const musicVolume = p.voice?.musicVolume ?? 0.15;
  const curIdx = t.scenes.reduce((acc, s, i) => (frame >= s.from ? i : acc), 0);
  const cur = p.scenes[curIdx]!;
  const local = frame - t.scenes[curIdx]!.from;
  const dur = t.scenes[curIdx]!.dur;
  const realityFrom = Math.round(dur * 0.42);
  const s = spring({ frame: local, fps, config: { damping: 14, stiffness: 170 } });

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
      <AbsoluteFill style={{ background: T.bg, color: T.text, fontFamily: family }}>
        <Backdrop backdrop={p.backdrop} bg={T.bg} />
        <Audio src={staticFile('sfx/cift-dongu.wav')} loop volume={(f) => musicVolume * interpolate(f, [0, 8, t.total - 20, t.total - 1], [0.6, 1, 1, 0], clamp)} />
        {p.scenes.map((sc, i) => (
          <Sequence key={sc.id} from={t.scenes[i]!.from} durationInFrames={t.scenes[i]!.dur} layout="none">
            {sc.component === 'bg-pair' && (
              <Sequence from={Math.round(t.scenes[i]!.dur * 0.42)} layout="none">
                <Audio src={staticFile('sfx/pop.wav')} volume={0.6} />
              </Sequence>
            )}
            {sc.audio && <Audio src={staticFile(sc.audio.src)} />}
          </Sequence>
        ))}

        {cur.component === 'bg-hook' && (
          <div style={{ position: 'absolute', top: 560, left: SAFE.left, right: SAFE.right, textAlign: 'center', opacity: s, scale: 0.9 + 0.1 * s }}>
            <div style={{ fontSize: 120, fontWeight: 800, lineHeight: 1.05 }}>{cur.onScreenText}</div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 24, marginTop: 50 }}>
              <Tag color={mix(T.bg, T.text, 0.3)} ink={T.bg} text={strings.expectation} />
              <Tag color={T.accent} ink={T.bg} text={strings.reality} />
            </div>
          </div>
        )}

        {cur.component === 'bg-pair' && (
          <>
            {cur.props.heading ? <div style={{ position: 'absolute', top: SAFE.top + 10, left: SAFE.left, fontSize: 40, fontWeight: 800, letterSpacing: 3, color: mix(T.bg, T.text, 0.55) }}>{String(cur.props.heading).toLocaleUpperCase(p.lang === 'en' ? 'en' : 'tr')}</div> : null}
            <Card top={300} label={strings.expectation} face={cur.props.expectation as Face} color={mix(T.bg, T.text, 0.3)} fill={mix(T.bg, T.text, 0.05)} s={s} faded={local >= realityFrom} />
            {/* Hard cut: no easing, the REALITY card lands in one frame (only a small grow) */}
            {local >= realityFrom && (
              <Card top={850} label={strings.reality} face={cur.props.reality as Face} color={T.accent} fill={mix(T.bg, T.accent, 0.14)} s={spring({ frame: local - realityFrom, fps, config: { damping: 10, stiffness: 320 } })} strong />
            )}
          </>
        )}

        {cur.component === 'bg-punch' && (
          <div style={{ position: 'absolute', top: 600, left: SAFE.left, right: SAFE.right, textAlign: 'center', opacity: s, scale: 0.9 + 0.1 * s }}>
            <div style={{ fontSize: 100, fontWeight: 800, lineHeight: 1.1, color: T.accent }}>{cur.onScreenText}</div>
          </div>
        )}

        <Altyazi words={words} t={sec} font={family} color={T.text} accent={T.accent} top={1480} size={54} />
      </AbsoluteFill>
    </LangContext.Provider>
  );
};

const Tag: React.FC<{ color: string; ink: string; text: string }> = ({ color, ink, text }) => (
  <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: 3, background: color, color: ink, padding: '10px 26px', borderRadius: 14 }}>{text}</div>
);

const Card: React.FC<{ top: number; label: string; face: Face; color: string; fill: string; s: number; faded?: boolean; strong?: boolean }> = ({ top, label, face, color, fill, s, faded, strong }) => (
  <div
    style={{
      position: 'absolute',
      top,
      left: SAFE.left,
      right: SAFE.right,
      height: 500,
      boxSizing: 'border-box',
      padding: '30px 40px',
      borderRadius: 44,
      background: fill,
      border: `${strong ? 8 : 4}px solid ${color}`,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 14,
      opacity: faded ? 0.5 : Math.min(1, s * 1.5),
      scale: strong ? 0.94 + 0.06 * s : 0.96 + 0.04 * s,
    }}
  >
    <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: 4, color }}>{label}</div>
    <div style={{ fontSize: 190, lineHeight: 1.05 }}>{face.emoji}</div>
    <div style={{ fontSize: 58, fontWeight: 800, lineHeight: 1.12, textAlign: 'center', color: T.text }}>{face.text}</div>
  </div>
);
