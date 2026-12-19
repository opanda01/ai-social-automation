import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/InterTight';
import type { Script } from '@ro/pipeline/script';
import { Altyazi } from '../../components/Altyazi';
import { Backdrop } from '../../components/Backdrop';
import { SAFE } from '../../layout';
import { LangContext, STRINGS, useStrings } from '../../strings';
import { estimateWords, timeline } from '../hikaye-anlatimi/props';
import { Cizim } from './Cizim';
import { pickDrawing } from './cizim-sec';

const { fontFamily } = loadFont('normal', { weights: ['500', '700', '800'], subsets: ['latin', 'latin-ext'] });
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Clean, trustworthy guide palette: off-white page, navy text, green accent, amber warning. */
const T = { bg: '#F7F5EF', text: '#14213D', accent: '#2E9E6B' };
const WARN = '#E0A030';
const mix = (a: string, b: string, k: number) => {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(p(a, i) * (1 - k) + p(b, i) * k).toString(16).padStart(2, '0')).join('');
};

export const stepsTimeline = timeline;

/**
 * Step by step: hook, numbered step cards, "most common mistake", close.
 * Every step has an animated drawing; the source goes in the caption, not on screen. Progress dots on top.
 * With a backdrop picture the text turns white with a shadow.
 */
export const AdimAdim: React.FC<Script> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const strings = STRINGS[p.lang ?? 'tr']; // this component is the provider, so it reads the language itself
  const t = timeline(p);
  const sec = frame / fps;
  const words = p.scenes.map((sc) => sc.words ?? estimateWords(sc.voiceover, sc.startSec, sc.durationSec));
  const musicVolume = p.voice?.musicVolume ?? 0.18;
  const curIdx = t.scenes.reduce((acc, s, i) => (frame >= s.from ? i : acc), 0);
  const cur = p.scenes[curIdx]!;
  const local = frame - t.scenes[curIdx]!.from;
  const cardCount = p.scenes.filter((s) => s.component === 'step-card').length;
  const activeNo = cur.component === 'step-card' ? Number(cur.props.no) : cur.component === 'step-mistake' || cur.component === 'step-close' ? cardCount + 1 : 0;
  const s = spring({ frame: local, fps, config: { damping: 14, stiffness: 160 } });
  const pic = !!p.backdrop;
  const ink = pic ? '#FFFFFF' : T.text;
  const shadow = pic ? '0 6px 30px rgba(0,0,0,0.75), 0 2px 6px rgba(0,0,0,0.8)' : 'none';
  const family = `${fontFamily}, system-ui, sans-serif`;

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
      <AbsoluteFill style={{ background: T.bg, color: T.text, fontFamily: family }}>
        <Backdrop backdrop={p.backdrop} bg={T.bg} />
        <Audio src={staticFile('sfx/muzik-dongu.wav')} loop volume={(f) => musicVolume * interpolate(f, [0, 8, t.total - 20, t.total - 1], [0.6, 1, 1, 0], clamp)} />
        {p.scenes.map((sc, i) => (
          <Sequence key={sc.id} from={t.scenes[i]!.from} durationInFrames={t.scenes[i]!.dur} layout="none">
            {(sc.component === 'step-card' || sc.component === 'step-mistake') && <Audio src={staticFile('sfx/pop.wav')} volume={0.45} />}
            {sc.audio && <Audio src={staticFile(sc.audio.src)} />}
          </Sequence>
        ))}

        {/* Progress dots: the steps, then the mistake */}
        <div style={{ position: 'absolute', top: SAFE.top + 10, left: SAFE.left, right: SAFE.right, display: 'flex', gap: 14 }}>
          {Array.from({ length: cardCount + 1 }, (_, k) => (
            <div key={k} style={{ flex: 1, height: 12, borderRadius: 6, background: k + 1 <= activeNo ? (k + 1 === cardCount + 1 ? WARN : T.accent) : pic ? 'rgba(255,255,255,0.45)' : mix(T.bg, T.text, 0.16) }} />
          ))}
        </div>

        {cur.component === 'step-hook' && (
          // Readable on the very first frame: the hook does not wait for its entrance (cover frame)
          <div style={{ position: 'absolute', top: 420, left: SAFE.left, right: SAFE.right, textAlign: 'center', scale: 1.06 - 0.06 * s, color: ink, textShadow: shadow }}>
            <div style={{ display: 'inline-block', fontSize: 40, fontWeight: 800, letterSpacing: 4, color: '#FFFFFF', background: T.accent, padding: '12px 30px', borderRadius: 14, marginBottom: 40, textShadow: 'none' }}>{strings.stepByStep}</div>
            <div style={{ fontSize: 138, fontWeight: 800, lineHeight: 1.04 }}>{cur.onScreenText}</div>
          </div>
        )}

        {(cur.component === 'step-card' || cur.component === 'step-mistake') && (
          // Sequence: the drawing comes alive from the first frame of its own scene
          <Sequence key={cur.id} from={t.scenes[curIdx]!.from} layout="none">
            <Step s={s} mistake={cur.component === 'step-mistake'} no={cur.component === 'step-card' ? Number(cur.props.no) : 0} props={cur.props as Record<string, string | undefined>} ink={ink} shadow={shadow} />
          </Sequence>
        )}

        {cur.component === 'step-close' && (
          <div style={{ position: 'absolute', bottom: 620, left: SAFE.left, right: SAFE.right, textAlign: 'center', opacity: s, translate: `0 ${(1 - s) * 30}px`, textShadow: pic ? '0 6px 30px rgba(0,0,0,0.85), 0 2px 6px rgba(0,0,0,0.9)' : 'none' }}>
            <div style={{ fontSize: 96, fontWeight: 800, lineHeight: 1.08, color: pic ? '#FFFFFF' : T.accent }}>{cur.onScreenText}</div>
            <div style={{ fontSize: 40, fontWeight: 500, marginTop: 30, color: pic ? '#FFCB45' : mix(T.bg, T.text, 0.6) }}>{strings.checkSource}</div>
          </div>
        )}

        <Altyazi words={words} t={sec} font={family} color={ink} accent={pic ? '#FFCB45' : T.accent} top={1400} size={pic ? 62 : 54} />
      </AbsoluteFill>
    </LangContext.Provider>
  );
};

/** A step: number and short title on top, a big animated drawing in the middle. Voice and subtitles carry the text. */
const Step: React.FC<{ s: number; mistake: boolean; no: number; props: Record<string, string | undefined>; ink: string; shadow: string }> = ({ s, mistake, no, props, ink, shadow }) => {
  const strings = useStrings();
  const color = mistake ? WARN : T.accent;
  return (
    <>
      <div style={{ position: 'absolute', top: SAFE.top + 70, left: SAFE.left, right: SAFE.right, textAlign: 'center', color: ink, textShadow: shadow, opacity: s, translate: `0 ${(1 - s) * -30}px` }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 108, height: 108, padding: mistake ? '0 36px' : 0, borderRadius: 54, background: color, color: mistake ? '#3A2A00' : '#FFFFFF', fontSize: mistake ? 44 : 66, fontWeight: 800, textShadow: 'none', marginBottom: 24 }}>{mistake ? strings.mistake : no}</div>
        <div style={{ fontSize: 82, fontWeight: 800, lineHeight: 1.08 }}>{props.title}</div>
      </div>
      <div style={{ position: 'absolute', top: 700, left: SAFE.left, right: SAFE.right }}>
        <Cizim name={pickDrawing(props.title ?? '', props.text ?? '', props.drawing)} text={`${props.title} ${props.text}`} label={ink} />
      </div>
      <div style={{ position: 'absolute', top: 1260, left: SAFE.left, right: SAFE.right, textAlign: 'center', color: ink, textShadow: shadow, opacity: s }}>
        {props.warning && <div style={{ fontSize: 38, fontWeight: 800, color: '#FFCB45', marginBottom: 8 }}>⚠ {props.warning}</div>}
      </div>
    </>
  );
};
