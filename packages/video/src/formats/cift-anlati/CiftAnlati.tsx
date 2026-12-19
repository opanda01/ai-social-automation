import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/LilitaOne';
import type { Script } from '@ro/pipeline/script';
import { CHAT_THEMES, themeOf } from '@ro/pipeline/themes';
import { Backdrop } from '../../components/Backdrop';
import { PopCaption } from '../../components/PopCaption';
import { Karakter, type Ifade, type Kim } from '../../characters/Karakter';
import { LangContext } from '../../strings';
import { estimateWords, timeline, type WordTiming } from '../hikaye-anlatimi/props';

const { fontFamily: FONT } = loadFont('normal', { subsets: ['latin', 'latin-ext'] });
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const pairTimeline = timeline;

/** Highlight colour per speaker, and the outline of the big words. */
const VOICE: Record<Kim, string> = { ece: '#BFE3A8', mert: '#FFC39B' };
const OUTLINE = '#3F2E28';

/** Mouth openness 0-1: opens and closes quickly while a word is being said, closed in between. */
function mouthAt(words: WordTiming[], sec: number): number {
  const w = words.find((x) => sec >= x.startSec && sec <= x.endSec);
  if (!w) return 0;
  return 0.35 + 0.65 * Math.abs(Math.sin((sec - w.startSec) * 17));
}

/**
 * Couple dialog: Ece and Mert side by side. The speaker is lit, bigger and moves their mouth with the words; the other
 * listens and blinks. Big outlined words on top in the speaker's colour. A reproach line shakes and pushes in with a red edge.
 */
export const CiftAnlati: React.FC<Script> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sec = frame / fps;
  const T = themeOf(CHAT_THEMES, p.theme);
  const t = timeline(p);
  const idx = Math.max(0, t.scenes.reduce((acc, s, i) => (frame >= s.from ? i : acc), 0));
  const sc = p.scenes[idx]!;
  const pr = sc.props as { who: Kim; expression: Ifade; reproach: boolean };
  const words = p.scenes.flatMap((s) => s.words ?? estimateWords(s.voiceover, s.startSec, s.durationSec));
  const musicVolume = p.voice?.musicVolume ?? 0.12;
  const hit = pr.reproach ? spring({ frame: frame - t.scenes[idx]!.from, fps, config: { damping: 12, stiffness: 260, mass: 0.5 } }) : 0;
  const talk = mouthAt(words, sec);

  const Side: React.FC<{ kim: Kim }> = ({ kim }) => {
    const speaking = pr.who === kim;
    const blink = !speaking && (frame + (kim === 'ece' ? 0 : 41)) % 96 < 4 ? 1 : 0;
    const bob = speaking ? Math.sin(sec * 5) * 6 : 0;
    return (
      <div style={{ position: 'absolute', bottom: 330, [kim === 'ece' ? 'left' : 'right']: -150, width: 820, height: 984, transform: `translateY(${-bob}px) scale(${speaking ? 1.04 : 0.94})`, transformOrigin: '50% 100%', opacity: speaking ? 1 : 0.78, filter: speaking ? undefined : 'saturate(0.7)' }}>
        <Karakter kim={kim} ifade={speaking ? pr.expression : 'mutlu'} blink={blink} tilt={speaking ? Math.sin(sec * 3) * 2 : 0} agiz={speaking ? talk : undefined} style={{ width: '100%', height: '100%' }} />
      </div>
    );
  };

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
      <AbsoluteFill style={{ background: T.bg }}>
        <Backdrop backdrop={p.backdrop} bg={T.bg} />
        <Audio src={staticFile('sfx/muzik-dongu.wav')} loop volume={(f) => musicVolume * interpolate(f, [0, 10, t.total - 45, t.total - 1], [0, 1, 1, 0], clamp)} />
        {p.scenes.map((s, i) => (
          <Sequence key={s.id} from={t.scenes[i]!.from} durationInFrames={t.scenes[i]!.dur} layout="none">
            {s.audio && <Audio src={staticFile(s.audio.src)} />}
          </Sequence>
        ))}
        <AbsoluteFill style={{ transform: `scale(${1 + 0.1 * hit})`, transformOrigin: '50% 60%' }}>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 520, background: T.ink, opacity: 0.08 }} />
          <Side kim="ece" />
          <Side kim="mert" />
        </AbsoluteFill>
        {pr.reproach && <AbsoluteFill style={{ opacity: Math.min(1, hit), background: 'radial-gradient(ellipse at 50% 48%, rgba(176,40,30,0) 42%, rgba(176,40,30,0.5) 100%)' }} />}
        <PopCaption words={words} sec={sec} frame={frame} fps={fps} font={FONT} top={pr.reproach ? 320 : 360} size={pr.reproach ? 124 : 100} active={pr.reproach ? '#FF5A47' : VOICE[pr.who]} base={pr.reproach ? '#FFD9D2' : '#FFFFFF'} stroke={OUTLINE} strokeWidth={pr.reproach ? 22 : 17} upper lang={p.lang ?? 'tr'} shake={pr.reproach} />
      </AbsoluteFill>
    </LangContext.Provider>
  );
};
