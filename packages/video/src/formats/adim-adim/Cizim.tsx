import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { useStrings } from '../../strings';
import type { DrawingName } from './cizim-sec';

/**
 * The drawing on a step card (800x340). Drawn in code, appears piece by piece at the start of the scene.
 * No flags, official logos or faces. Numbers and levels shown come only from the card text.
 */
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const K = '#14213D'; // line (navy)
const Y = '#2E9E6B'; // green
const A = '#E0A526'; // amber
const R = '#D9534F'; // cross red
const B = '#FFFFFF';
const G = '#C9CEDA';

interface DrawProps {
  /** Frames since the scene began */
  f: number;
  /** Spring entrance starting at frame n (0 to 1) */
  gir: (n: number) => number;
  text: string;
  labels: ReturnType<typeof useStrings>;
  /** Colour of text outside the shapes (white over a picture) */
  label: string;
}

const Belirt: React.FC<{ s: number; x: number; y: number; children: React.ReactNode }> = ({ s, x, y, children }) => (
  <g transform={`translate(${x} ${y}) scale(${Math.max(0, s)})`} opacity={Math.min(1, s * 1.5)}>{children}</g>
);
const Yazi: React.FC<{ x?: number; y?: number; size?: number; renk?: string; children: React.ReactNode }> = ({ x = 0, y = 0, size = 40, renk = K, children }) => (
  <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight={800} fill={renk}>{children}</text>
);
/** A line that draws itself */
const Ciz: React.FC<{ d: string; f: number; bas: number; renk?: string; kalin?: number; sure?: number }> = ({ d, f, bas, renk = K, kalin = 12, sure = 10 }) =>
  f < bas ? null : <path d={d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={interpolate(f, [bas, bas + sure], [1, 0], clamp)} fill="none" stroke={renk} strokeWidth={kalin} strokeLinecap="round" strokeLinejoin="round" />;

const Zarf: React.FC<{ w?: number }> = ({ w = 190 }) => (
  <g>
    <rect x={-w / 2} y={-w * 0.32} width={w} height={w * 0.64} rx={14} fill={B} stroke={K} strokeWidth={10} />
    <path d={`M ${-w / 2 + 8} ${-w * 0.3} L 0 ${w * 0.04} L ${w / 2 - 8} ${-w * 0.3}`} fill="none" stroke={K} strokeWidth={10} strokeLinejoin="round" />
  </g>
);
const Takvim: React.FC<{ renk: string; isaret?: React.ReactNode }> = ({ renk, isaret }) => (
  <g>
    <rect x={-105} y={-105} width={210} height={210} rx={22} fill={B} stroke={K} strokeWidth={10} />
    <path d="M -105 -55 V -83 Q -105 -105 -83 -105 H 83 Q 105 -105 105 -83 V -55 Z" fill={renk} stroke={K} strokeWidth={10} />
    {[-55, 55].map((x) => <rect key={x} x={x - 8} y={-132} width={16} height={48} rx={8} fill={K} />)}
    {[0, 1, 2].map((s) => [0, 1, 2, 3].map((c) => <rect key={`${s}-${c}`} x={-76 + c * 42} y={-30 + s * 40} width={26} height={24} rx={5} fill={G} />))}
    {isaret}
  </g>
);
const Bina: React.FC<{ renk: string }> = ({ renk }) => (
  <g stroke={K} strokeWidth={10} strokeLinejoin="round">
    <path d="M -110 -40 L 0 -115 L 110 -40 Z" fill={renk} />
    <rect x={-95} y={-40} width={190} height={130} fill={B} />
    {[-60, 0, 60].map((x) => <rect key={x} x={x - 14} y={-10} width={28} height={70} fill={G} strokeWidth={8} />)}
    <rect x={-120} y={90} width={240} height={20} rx={8} fill={K} />
  </g>
);
const Kagit: React.FC = () => (
  <g>
    <path d="M -95 -130 H 45 L 95 -80 V 130 H -95 Z" fill={B} stroke={K} strokeWidth={10} strokeLinejoin="round" />
    <path d="M 45 -130 V -80 H 95" fill="none" stroke={K} strokeWidth={10} strokeLinejoin="round" />
  </g>
);
const Tik: React.FC<{ renk?: string }> = ({ renk = Y }) => (
  <g>
    <circle r={38} fill={renk} />
    <path d="M -18 2 L -5 16 L 20 -13" fill="none" stroke={B} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

const SCENES: Record<DrawingName, (o: DrawProps) => React.ReactNode> = {
  'no-phone': ({ f, gir }) => (
    <>
      <Belirt s={gir(2)} x={400} y={170}>
        <g transform={`rotate(${f < 24 ? Math.sin(f * 1.6) * 7 : 0})`}>
          <rect x={-78} y={-145} width={156} height={290} rx={30} fill={B} stroke={K} strokeWidth={12} />
          <rect x={-30} y={-125} width={60} height={14} rx={7} fill={K} />
          <path d="M -34 -34 q -14 6 -10 30 q 16 56 70 76 q 22 4 30 -12 l -28 -24 l -18 12 q -22 -12 -32 -34 l 14 -16 Z" fill={Y} />
        </g>
      </Belirt>
      <Ciz f={f} bas={20} d="M 285 50 L 515 290" renk={R} kalin={28} />
      <Ciz f={f} bas={28} d="M 515 50 L 285 290" renk={R} kalin={28} />
    </>
  ),
  mail: ({ f, gir, labels, label }) => (
    <>
      <Belirt s={gir(2)} x={interpolate(f, [8, 34], [150, 400], clamp)} y={interpolate(f, [8, 34], [120, 170], clamp)}>
        <Zarf w={230} />
      </Belirt>
      <Ciz f={f} bas={10} d="M 70 190 H 180" renk={G} />
      <Ciz f={f} bas={14} d="M 40 235 H 190" renk={G} />
      <Belirt s={gir(32)} x={640} y={170}>
        <g transform="scale(0.9)"><Zarf w={170} /></g>
        <g transform="translate(78 -54)"><Tik /></g>
        <Yazi y={115} size={40} renk={label}>{labels.drawWritten}</Yazi>
      </Belirt>
      <Ciz f={f} bas={30} d="M 535 170 H 525" renk={Y} />
    </>
  ),
  'two-ways': ({ gir, label }) => {
    const [sol, sag] = ['1', '2'];
    return (
      <>
        <Belirt s={gir(3)} x={200} y={145}>
          <g transform="scale(0.9)"><Takvim renk={G} /></g>
          <Yazi y={150} size={44} renk={label}>{sol}</Yazi>
        </Belirt>
        <Belirt s={gir(16)} x={600} y={145}>
          <g transform="scale(0.9)"><Takvim renk={Y} /></g>
          <Yazi y={150} size={44} renk={label}>{sag}</Yazi>
        </Belirt>
        <Belirt s={gir(30)} x={400} y={145}>
          <circle r={52} fill={A} />
          <Yazi size={68}>≠</Yazi>
        </Belirt>
      </>
    );
  },
  time: ({ f, gir, text, label }) => {
    const m = /(\d+)\s*(days?|months?|years?|weeks?|hours?|gün|ay|yıl|hafta|saat)/i.exec(text);
    return (
      <>
        <Belirt s={gir(2)} x={m ? 230 : 400} y={170}>
          <circle r={138} fill={B} stroke={K} strokeWidth={12} />
          {Array.from({ length: 12 }, (_, i) => <rect key={i} x={-4} y={-122} width={8} height={20} rx={4} fill={K} transform={`rotate(${i * 30})`} />)}
          <rect x={-7} y={-92} width={14} height={100} rx={7} fill={Y} transform={`rotate(${f * 9})`} />
          <rect x={-8} y={-62} width={16} height={70} rx={8} fill={K} transform={`rotate(${f * 0.75})`} />
          <circle r={15} fill={K} />
        </Belirt>
        {m && (
          <Belirt s={gir(12)} x={575} y={170}>
            <Yazi y={-30} size={170} renk={Y}>{Math.round(interpolate(f, [12, 30], [0, Number(m[1])], clamp))}</Yazi>
            <Yazi y={95} size={64} renk={label}>{m[2]!.toLowerCase()}</Yazi>
          </Belirt>
        )}
      </>
    );
  },
  school: ({ f, gir, labels, label }) => (
    <>
      <Belirt s={gir(2)} x={160} y={150}>
        <Bina renk={A} />
        <Yazi y={160} size={42} renk={label}>{labels.drawSchool}</Yazi>
      </Belirt>
      <Belirt s={gir(10)} x={640} y={150}>
        <Bina renk={Y} />
        <Yazi y={160} size={42} renk={label}>{labels.drawInstitution}</Yazi>
      </Belirt>
      <Ciz f={f} bas={18} d="M 295 185 H 505 M 475 158 L 508 185 L 475 212" renk={G} />
      <Belirt s={gir(18)} x={interpolate(f, [22, 44], [315, 455], clamp)} y={120}>
        <g transform="scale(0.36)"><Kagit /></g>
      </Belirt>
    </>
  ),
  calendar: ({ gir }) => (
    <Belirt s={gir(2)} x={400} y={185}>
      <g transform="scale(1.25)">
        <Takvim renk={Y} />
        <Belirt s={gir(18)} x={8} y={22}><Tik renk={A} /></Belirt>
      </g>
    </Belirt>
  ),
  language: ({ gir, text }) => {
    const level = /\b[ABC][12]\b/.exec(text)?.[0];
    return (
      <>
        <Belirt s={gir(3)} x={230} y={160}>
          <path d="M -140 -100 H 140 V 60 H -40 L -100 120 L -92 60 H -140 Z" fill={B} stroke={K} strokeWidth={10} strokeLinejoin="round" />
          <Yazi y={-20} size={level ? 96 : 62}>{level ?? 'A B C'}</Yazi>
        </Belirt>
        <Belirt s={gir(18)} x={570} y={180}>
          <path d="M -140 -100 H 140 V 60 H 92 L 100 120 L 40 60 H -140 Z" fill={Y} stroke={K} strokeWidth={10} strokeLinejoin="round" />
          <Yazi y={-20} size={76} renk={B}>Hello</Yazi>
        </Belirt>
      </>
    );
  },
  money: ({ gir, text }) => (
    <>
      {[0, 1, 2, 3].map((i) => (
        <Belirt key={i} s={gir(4 + i * 6)} x={270} y={270 - i * 52}>
          <ellipse rx={130} ry={36} fill={A} stroke={K} strokeWidth={10} />
        </Belirt>
      ))}
      <Belirt s={gir(26)} x={570} y={170}>
        <circle r={110} fill={Y} />
        <Yazi size={130} renk={B}>{/[€$£₺]/.exec(text)?.[0] ?? '$'}</Yazi>
      </Belirt>
    </>
  ),
  work: ({ gir }) => (
    <Belirt s={gir(2)} x={400} y={180}>
      <path d="M -60 -80 V -125 H 60 V -80" fill="none" stroke={K} strokeWidth={18} strokeLinejoin="round" />
      <rect x={-170} y={-80} width={340} height={210} rx={28} fill={Y} stroke={K} strokeWidth={12} />
      <path d="M -170 15 H 170" stroke={K} strokeWidth={12} />
      <rect x={-34} y={-8} width={68} height={46} rx={10} fill={A} stroke={K} strokeWidth={10} />
    </Belirt>
  ),
  home: ({ gir }) => (
    <Belirt s={gir(2)} x={400} y={180}>
      <rect x={-130} y={-30} width={260} height={170} fill={B} stroke={K} strokeWidth={12} />
      <path d="M -175 -15 L 0 -145 L 175 -15 Z" fill={A} stroke={K} strokeWidth={12} strokeLinejoin="round" />
      <rect x={-35} y={45} width={70} height={95} rx={8} fill={Y} stroke={K} strokeWidth={10} />
    </Belirt>
  ),
  question: ({ gir }) => (
    <>
      {[[210, 205, 0.7, 14], [400, 160, 1.15, 2], [590, 205, 0.7, 24]].map(([x, y, b, n]) => (
        <Belirt key={x} s={gir(n!)} x={x!} y={y!}>
          <g transform={`scale(${b})`}>
            <circle r={105} fill={A} stroke={K} strokeWidth={12} />
            <Yazi size={140} renk={B}>?</Yazi>
          </g>
        </Belirt>
      ))}
    </>
  ),
  'not-on-list': ({ f, gir }) => (
    <>
      <Belirt s={gir(2)} x={400} y={170}>
        <g transform="scale(1.2)">
          <Kagit />
          {[0, 1, 2, 3].map((i) => <rect key={i} x={-60} y={-60 + i * 46} width={120} height={16} rx={8} fill={G} />)}
        </g>
      </Belirt>
      <Belirt s={gir(16)} x={525} y={270}><circle r={66} fill={R} /></Belirt>
      <Ciz f={f} bas={20} d="M 500 245 L 550 295" renk={B} kalin={18} />
      <Ciz f={f} bas={24} d="M 550 245 L 500 295" renk={B} kalin={18} />
    </>
  ),
  suitcase: ({ gir }) => (
    <Belirt s={gir(2)} x={400} y={185}>
      <path d="M -55 -95 V -140 H 55 V -95" fill="none" stroke={K} strokeWidth={18} strokeLinejoin="round" />
      <rect x={-140} y={-95} width={280} height={220} rx={34} fill={A} stroke={K} strokeWidth={12} />
      {[-70, 70].map((x) => <path key={x} d={`M ${x} -95 V 125`} stroke={K} strokeWidth={14} />)}
      {[-85, 85].map((x) => <circle key={x} cx={x} cy={145} r={18} fill={K} />)}
    </Belirt>
  ),
  document: ({ f, gir }) => (
    <Belirt s={gir(2)} x={400} y={170}>
      <g transform="scale(1.15)">
        <Kagit />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <Ciz f={f} bas={10 + i * 8} d={`M -62 ${-50 + i * 58} l 14 14 l 24 -28`} renk={Y} />
            <Ciz f={f} bas={14 + i * 8} d={`M 8 ${-46 + i * 58} H 64`} renk={G} />
          </g>
        ))}
      </g>
    </Belirt>
  ),
};

export const Cizim: React.FC<{ name: DrawingName; text: string; label: string }> = ({ name, text, label }) => {
  const labels = useStrings();
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const gir = (n: number) => (f < n ? 0 : spring({ frame: f - n, fps, config: { damping: 11, stiffness: 150 } }));
  // A slight drift for the whole scene so the drawing does not freeze once it has entered
  return (
    <svg viewBox="0 0 800 340" width="100%" style={{ display: 'block', overflow: 'visible', filter: 'drop-shadow(0 14px 30px rgba(0,0,0,0.6))', translate: `0 ${Math.sin(f / 14) * 12}px`, scale: 1 + Math.min(f / 150, 1) * 0.07 }}>
      {SCENES[name]({ f, gir, text, labels, label })}
    </svg>
  );
};
