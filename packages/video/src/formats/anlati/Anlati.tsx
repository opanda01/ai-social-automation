import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont as loadBold } from '@remotion/google-fonts/LilitaOne';
import { loadFont as loadSerif } from '@remotion/google-fonts/EBGaramond';
import type { Script } from '@ro/pipeline/script';
import { STORY_THEMES, themeOf } from '@ro/pipeline/themes';
import { Backdrop } from '../../components/Backdrop';
import { PopCaption } from '../../components/PopCaption';
import { LangContext } from '../../strings';
import { SahneArt } from '../hikaye-anlatimi/Sahne';
import { estimateWords, timeline, type Sahne } from '../hikaye-anlatimi/props';

const { fontFamily: BOLD } = loadBold('normal', { subsets: ['latin', 'latin-ext'] });
const { fontFamily: SERIF } = loadSerif('italic', { weights: ['500'], subsets: ['latin', 'latin-ext'] });
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const narrationTimeline = timeline;

/**
 * Narration: every sentence has its own drawn scene, one or two big words at a time as the caption, a slow camera, hard cuts.
 * The cover sentence sits on top of the first scene. Music is quiet and fades out at the end.
 */
export const Anlati: React.FC<Script> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sec = frame / fps;
  const T = themeOf(STORY_THEMES, p.theme);
  const t = timeline(p);
  const idx = Math.max(0, t.scenes.reduce((acc, s, i) => (frame >= s.from ? i : acc), 0));
  const sc = p.scenes[idx]!;
  const prev = idx > 0 ? (p.scenes[idx - 1]!.props.sahne as Sahne | undefined) : undefined;
  const words = p.scenes.flatMap((s) => s.words ?? estimateWords(s.voiceover, s.startSec, s.durationSec));
  const musicVolume = p.voice?.musicVolume ?? 0.12;
  const intro = spring({ frame, fps, config: { damping: 16 } });

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
      <AbsoluteFill style={{ background: T.paper }}>
        <Backdrop backdrop={p.backdrop} bg={T.paper} />
        <Audio src={staticFile('sfx/psy-lir-dongu.wav')} loop volume={(f) => musicVolume * interpolate(f, [0, 10, t.total - 45, t.total - 1], [0, 1, 1, 0], clamp)} />
        {p.scenes.map((s, i) => (
          <Sequence key={s.id} from={t.scenes[i]!.from} durationInFrames={t.scenes[i]!.dur} layout="none">
            {s.audio && <Audio src={staticFile(s.audio.src)} />}
          </Sequence>
        ))}

        {/* The picture: slow push-in comes from the drawing itself (SahneArt) */}
        {/* Clipped with a soft bottom edge: ground and sea fills run far past the picture */}
        <div style={{ position: 'absolute', top: 330, left: 60, width: 960, height: 1000, overflow: 'hidden', maskImage: 'linear-gradient(to bottom, #000 78%, transparent 100%)' }}>
          <div style={{ width: 960, height: 820 }}>
            <SahneArt key={sc.id} sahne={sc.props.sahne as Sahne} prev={prev} f={frame - t.scenes[idx]!.from} dur={t.scenes[idx]!.dur} fps={fps} giris={idx === 0} />
          </div>
        </div>

        {idx === 0 && sc.onScreenText && (
          <div style={{ position: 'absolute', top: 200, left: 90, right: 90, textAlign: 'center', fontFamily: SERIF, fontStyle: 'italic', fontWeight: 500, fontSize: 70, lineHeight: 1.15, color: T.ink, opacity: Math.min(1, 0.4 + intro), translate: `0 ${(1 - intro) * -12}px` }}>
            {sc.onScreenText}
          </div>
        )}

        <PopCaption words={words} sec={sec} frame={frame} fps={fps} font={BOLD} top={1300} size={104} active={T.sun} stroke={T.ink} base="#FFFFFF" strokeWidth={15} upper lang={p.lang ?? 'tr'} />
      </AbsoluteFill>
    </LangContext.Provider>
  );
};
