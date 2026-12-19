import React from 'react';
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Nunito';
import type { Script } from '@ro/pipeline/script';
import { CROSSFADE_SEC } from '@ro/pipeline/formats/klip-montaj';
import { SAFE } from '../../layout';
import { timeline } from '../hikaye-anlatimi/props';

const { fontFamily } = loadFont('normal', { weights: ['700', '800'], subsets: ['latin', 'latin-ext'] });
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const T = { bg: '#2E1F1A', text: '#FFF6E9', accent: '#E9A24C' };
const SHADOW = '0 3px 18px rgba(0,0,0,0.65), 0 1px 3px rgba(0,0,0,0.8)';

export const montageTimeline = timeline;

/**
 * Clip montage: consecutive scenes with the same src play as one clip without a break; clips join with a crossfade.
 * Watermark rule: corners are never covered, and the slow zoom is anchored to the bottom-right corner (a mark there is not cropped).
 */
export const KlipMontaj: React.FC<Script> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const family = `${fontFamily}, system-ui, sans-serif`;
  const t = timeline(p);
  const fade = Math.round(CROSSFADE_SEC * fps);
  const musicVolume = p.voice?.musicVolume ?? 0.25;

  const clips: { src: string; wide: boolean; from: number; dur: number }[] = [];
  p.scenes.forEach((sc, i) => {
    const src = String(sc.props.src);
    const prev = clips.at(-1);
    if (prev?.src === src) prev.dur += t.scenes[i]!.dur;
    else clips.push({ src, wide: sc.props.wide === true, from: t.scenes[i]!.from, dur: t.scenes[i]!.dur });
  });

  const idx = t.scenes.reduce((acc, s, i) => (frame >= s.from ? i : acc), 0);
  const scene = p.scenes[idx]!;
  const local = frame - t.scenes[idx]!.from;
  const enter = spring({ frame: local, fps, config: { damping: 18, stiffness: 120 } });
  const hook = scene.component === 'clip-hook';
  const closing = scene.component === 'clip-closing';

  return (
    <AbsoluteFill style={{ background: T.bg, color: T.text, fontFamily: family }}>
      <Audio src={staticFile('sfx/muzik-dongu.wav')} loop volume={(f) => musicVolume * interpolate(f, [0, 15, t.total - 30, t.total - 1], [0, 1, 1, 0], clamp)} />
      {clips.map((k, i) => {
        const dur = k.dur + (i < clips.length - 1 ? fade : 0);
        return (
          <Sequence key={k.src} from={k.from} durationInFrames={dur}>
            <ClipLayer src={k.src} wide={k.wide} dur={dur} fade={fade} first={i === 0} last={i === clips.length - 1} />
          </Sequence>
        );
      })}
      {/* Warm tone: the clips' colours move closer to each other */}
      <AbsoluteFill style={{ background: T.accent, opacity: 0.1, mixBlendMode: 'soft-light' }} />

      {/* Little text on screen: only the hook and the closing (middle texts are small, near the bottom) */}
      {scene.onScreenText && (
        <div
          key={scene.id}
          style={{
            position: 'absolute',
            left: SAFE.left,
            right: SAFE.right,
            ...(hook ? { top: 430 } : closing ? { top: 680 } : { bottom: SAFE.bottom + 40 }),
            textAlign: 'center',
            fontSize: hook ? 92 : closing ? 82 : 60,
            fontWeight: hook || closing ? 800 : 700,
            lineHeight: 1.12,
            textShadow: SHADOW,
            // The hook is readable on the first frame too (cover picture)
            opacity: hook ? 1 : enter,
            translate: `0 ${hook ? 0 : (1 - enter) * 24}px`,
          }}
        >
          {scene.onScreenText}
          {closing && <div style={{ width: 160, height: 8, borderRadius: 4, background: T.accent, margin: '36px auto 0' }} />}
        </div>
      )}
    </AbsoluteFill>
  );
};

/** Height of the front picture of a wide clip (a 4:5 cut): about 70% of the screen. */
const WIDE_BOX = 1350;

const ClipLayer: React.FC<{ src: string; wide: boolean; dur: number; fade: number; first: boolean; last: boolean }> = ({ src, wide, dur, fade, first, last }) => {
  const f = useCurrentFrame();
  const opacity = first ? 1 : interpolate(f, [0, fade], [0, 1], clamp);
  const scale = interpolate(f, [0, dur], [1, 1.05], clamp);
  return (
    <AbsoluteFill style={{ opacity }}>
      {wide && <OffthreadVideo muted src={staticFile(src)} style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', scale: 1.15, filter: 'blur(36px) brightness(0.65)' }} />}
      <div style={{ position: 'absolute', left: 0, right: 0, top: wide ? (1920 - WIDE_BOX) / 2 : 0, height: wide ? WIDE_BOX : '100%', overflow: 'hidden' }}>
        <OffthreadVideo
          src={staticFile(src)}
          volume={(v) => 0.9 * interpolate(v, [0, fade], [first ? 1 : 0, 1], clamp) * interpolate(v, [dur - fade, dur], [1, last ? 0.3 : 0], clamp)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', scale, transformOrigin: wide ? '50% 100%' : '100% 100%', filter: 'saturate(1.05) contrast(1.02)' }}
        />
      </div>
    </AbsoluteFill>
  );
};
