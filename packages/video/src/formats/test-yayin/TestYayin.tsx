import React from 'react';
import { AbsoluteFill, Audio, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { SAFE } from '../../layout';
import { theme } from '../../themes/psikoloji';

/**
 * Yol haritası Faz 3.1: AI etiketi API testi için seslendirmesiz, kısa tanıtım videosu.
 * Ses yok (Piper ticari değil), yalnızca kendi sentezlediğimiz fon müziği. Hesapta kalabilir.
 */
export type TestYayinProps = {
  ust: string;
  baslik: string;
  alt: string;
};

export const TEST_YAYIN_SANIYE = 10;

export const TestYayin: React.FC<TestYayinProps> = ({ ust, baslik, alt }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const pop = (delay: number) => spring({ frame: frame - delay, fps, config: { damping: 14 } });
  const fadeOut = interpolate(frame, [durationInFrames - fps * 0.6, durationInFrames], [1, 0], { extrapolateLeft: 'clamp' });
  const bar = interpolate(frame, [0, durationInFrames], [0, 1]);

  return (
    <AbsoluteFill style={{ background: theme.bg, fontFamily: theme.font, color: theme.text, opacity: fadeOut }}>
      <Audio src={staticFile('sfx/muzik-dongu.wav')} volume={0.35} loop />
      <AbsoluteFill
        style={{
          padding: `${SAFE.top}px ${SAFE.right}px ${SAFE.bottom}px ${SAFE.left}px`,
          justifyContent: 'center',
          gap: 48,
        }}
      >
        <div style={{ fontSize: 44, fontWeight: 700, color: theme.secondary, letterSpacing: 4, transform: `translateY(${(1 - pop(5)) * 40}px)`, opacity: pop(5) }}>
          {ust}
        </div>
        <div style={{ fontSize: 104, fontWeight: 700, lineHeight: 1.08, transform: `scale(${0.9 + 0.1 * pop(15)})`, opacity: pop(15) }}>{baslik}</div>
        <div style={{ height: 10, width: 300, background: theme.accent, borderRadius: 5, transform: `scaleX(${pop(35)})`, transformOrigin: 'left' }} />
        <div style={{ fontSize: 52, fontWeight: 500, lineHeight: 1.3, opacity: pop(50) }}>{alt}</div>
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: 0, bottom: 0, height: 12, width: `${bar * 100}%`, background: theme.accent }} />
    </AbsoluteFill>
  );
};
