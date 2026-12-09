import React from 'react';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Backdrop as BackdropProps } from '@ro/pipeline/script';

/**
 * A picture behind the video. The page colour is laid over it (`dim`), so text written for that colour stays readable.
 * Slowly zooms in. Put it first inside the root, before the scenes.
 */
export const Backdrop: React.FC<{ backdrop?: BackdropProps; /** The format's page colour (any CSS colour). */ bg: string }> = ({ backdrop, bg }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  if (!backdrop) return null;
  const zoom = interpolate(frame, [0, durationInFrames], [1.04, 1.12], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill>
      <Img src={staticFile(backdrop.src)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})` }} />
      <AbsoluteFill style={{ background: `color-mix(in srgb, ${bg} ${Math.round(backdrop.dim * 100)}%, transparent)` }} />
    </AbsoluteFill>
  );
};
