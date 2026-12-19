import React from 'react';

/**
 * AI çift karakterleri: Ece ve Mert (niches/ai-cift.yaml, §4.2). Kodla çizilmiş 2D (SVG) → her videoda birebir aynı görünüm.
 * 6 ifade: mutlu, şaşkın, sinirli, utanmış, göz devirme, gülme. Kıyafet sabit.
 * viewBox 400×480 (göğüs hizası portre). Gerçek kişi, ünlü ya da marka benzerliği yok.
 */
export const IFADELER = ['mutlu', 'saskin', 'sinirli', 'utanmis', 'goz-devirme', 'gulme'] as const;
export type Ifade = (typeof IFADELER)[number];
export type Kim = 'ece' | 'mert';

const INK = '#2B2D42';
const PINK = '#EF476F';
const TEAL = '#06D6A0';

const LOOK: Record<Kim, { skin: string; skinShade: string; hair: string; top: string; topShade: string }> = {
  ece: { skin: '#F4C9A4', skinShade: '#E7B48D', hair: '#3B2626', top: TEAL, topShade: '#05B888' },
  mert: { skin: '#DFA57D', skinShade: '#CD9068', hair: '#23253A', top: PINK, topShade: '#D63A60' },
};

export interface KarakterProps {
  kim: Kim;
  ifade: Ifade;
  /** Göz kapalılık 0-1 (kırpma animasyonu için). */
  blink?: number;
  /** Baş eğimi (derece). */
  tilt?: number;
  /** Konuşurken ağız açıklığı 0-1; verilirse ifadenin ağzı yerine açılıp kapanan ağız çizilir. */
  agiz?: number;
  style?: React.CSSProperties;
}

export const Karakter: React.FC<KarakterProps> = ({ kim, ifade, blink = 0, tilt = 0, agiz, style }) => {
  const c = LOOK[kim];
  return (
    <svg viewBox="0 0 400 480" style={style}>
      {/* Arka saç (Ece: uzun, omuzlara iner; gövdenin ve boynun arkasında kalır) */}
      {kim === 'ece' && (
        <g transform={`rotate(${tilt} 200 330)`}>
          <path d="M92 170 C80 260 84 360 104 420 L150 420 C138 360 136 300 140 250 L260 250 C264 300 262 360 250 420 L296 420 C316 360 320 260 308 170 Z" fill={c.hair} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        </g>
      )}
      {/* Gövde ve kıyafet */}
      <g>
        <path d="M60 480 C70 380 130 340 200 340 C270 340 330 380 340 480 Z" fill={c.top} stroke={INK} strokeWidth={6} />
        {kim === 'mert' ? (
          <>
            {/* kapüşon yakası + ipler */}
            <path d="M140 352 C160 392 240 392 260 352" fill="none" stroke={c.topShade} strokeWidth={14} strokeLinecap="round" />
            <line x1={180} y1={380} x2={176} y2={430} stroke="#FFF4E8" strokeWidth={6} strokeLinecap="round" />
            <line x1={220} y1={380} x2={224} y2={430} stroke="#FFF4E8" strokeWidth={6} strokeLinecap="round" />
          </>
        ) : (
          <>
            {/* yuvarlak yaka + küçük kalp rozet */}
            <path d="M160 346 C175 372 225 372 240 346" fill="none" stroke={c.topShade} strokeWidth={10} strokeLinecap="round" />
            <path d="M262 410 c-6 -10 -20 -6 -14 6 l14 12 l14 -12 c6 -12 -8 -16 -14 -6 z" fill={PINK} stroke={INK} strokeWidth={3} />
          </>
        )}
        <rect x={176} y={300} width={48} height={50} rx={14} fill={c.skinShade} stroke={INK} strokeWidth={6} />
      </g>

      <g transform={`rotate(${tilt} 200 330)`}>
        {/* Kulaklar */}
        <ellipse cx={104} cy={210} rx={18} ry={24} fill={c.skin} stroke={INK} strokeWidth={6} />
        <ellipse cx={296} cy={210} rx={18} ry={24} fill={c.skin} stroke={INK} strokeWidth={6} />
        {kim === 'ece' && (
          <>
            <circle cx={100} cy={240} r={7} fill={PINK} stroke={INK} strokeWidth={3} />
            <circle cx={300} cy={240} r={7} fill={PINK} stroke={INK} strokeWidth={3} />
          </>
        )}
        {/* Yüz */}
        <path d="M110 170 C110 90 290 90 290 170 L290 220 C290 290 245 320 200 320 C155 320 110 290 110 220 Z" fill={c.skin} stroke={INK} strokeWidth={6} />
        {/* Sakal gölgesi (Mert) */}
        {kim === 'mert' && <path d="M128 240 C140 300 170 316 200 316 C230 316 260 300 272 240 C262 280 236 296 200 296 C164 296 138 280 128 240 Z" fill={c.skinShade} opacity={0.8} />}
        {/* Ön saç */}
        {kim === 'ece' ? (
          <path d="M100 180 C96 80 200 52 300 120 C306 150 304 170 300 186 C270 150 230 132 196 150 C170 120 130 140 100 180 Z" fill={c.hair} stroke={INK} strokeWidth={6} />
        ) : (
          <path d="M104 178 C94 100 150 62 206 64 C266 62 314 104 298 178 C290 148 272 132 248 128 C230 112 200 108 178 120 C150 122 118 140 104 178 Z" fill={c.hair} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        )}
        <Yuz ifade={ifade} blink={blink} agiz={agiz} />
      </g>
    </svg>
  );
};

/* ------------------------------ Yüz parçaları ------------------------------ */

const L = { x: 160, y: 210 };
const R = { x: 240, y: 210 };

const Yuz: React.FC<{ ifade: Ifade; blink: number; agiz?: number }> = ({ ifade, blink, agiz }) => (
  <g stroke={INK} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none">
    <Kaslar ifade={ifade} />
    <Gozler ifade={ifade} blink={blink} />
    <Allik ifade={ifade} />
    {agiz === undefined ? <Agiz ifade={ifade} /> : <KonusanAgiz ifade={ifade} open={agiz} />}
  </g>
);

const Kaslar: React.FC<{ ifade: Ifade }> = ({ ifade }) => {
  // [iç uç y, dış uç y] (sol kaş; sağ kaş simetrik)
  const brow: Record<Ifade, [number, number]> = {
    mutlu: [172, 168],
    saskin: [152, 150],
    sinirli: [184, 164],
    utanmis: [166, 176],
    'goz-devirme': [168, 170],
    gulme: [168, 164],
  };
  const [inner, outer] = brow[ifade];
  return (
    <>
      <path d={`M${L.x - 26} ${outer} Q${L.x} ${Math.min(inner, outer) - 8} ${L.x + 22} ${inner}`} />
      <path d={`M${R.x + 26} ${outer} Q${R.x} ${Math.min(inner, outer) - 8} ${R.x - 22} ${inner}`} />
    </>
  );
};

const Gozler: React.FC<{ ifade: Ifade; blink: number }> = ({ ifade, blink }) => {
  if (ifade === 'gulme' || ifade === 'mutlu') {
    // mutlu/gülme: kapalı yay gözler
    const h = ifade === 'gulme' ? 14 : 10;
    return (
      <>
        {[L, R].map((p, i) => (
          <path key={i} d={`M${p.x - 18} ${p.y + 4} Q${p.x} ${p.y - h} ${p.x + 18} ${p.y + 4}`} />
        ))}
      </>
    );
  }
  const ry = (ifade === 'saskin' ? 20 : ifade === 'sinirli' ? 11 : 15) * (1 - blink * 0.92);
  const rx = ifade === 'saskin' ? 16 : 13;
  const pupilDy = ifade === 'goz-devirme' ? -8 : ifade === 'utanmis' ? 6 : 0;
  const pupilDx = ifade === 'utanmis' ? -6 : 0;
  return (
    <>
      {[L, R].map((p, i) => (
        <g key={i}>
          <ellipse cx={p.x} cy={p.y} rx={rx} ry={Math.max(1.5, ry)} fill="#FFFFFF" />
          {ry > 4 && <circle cx={p.x + pupilDx} cy={p.y + pupilDy} r={ifade === 'saskin' ? 6 : 8} fill={INK} stroke="none" />}
          {/* göz devirme: üst kapak yarı kapalı */}
        </g>
      ))}
    </>
  );
};

const Allik: React.FC<{ ifade: Ifade }> = ({ ifade }) => {
  const o = ifade === 'utanmis' ? 0.75 : ifade === 'mutlu' || ifade === 'gulme' ? 0.35 : 0;
  if (!o) return null;
  return (
    <g stroke="none" fill={PINK} opacity={o}>
      <ellipse cx={138} cy={252} rx={20} ry={11} />
      <ellipse cx={262} cy={252} rx={20} ry={11} />
    </g>
  );
};

/** Konuşan ağız: kapalıyken ifadenin kendi ağzı; açıldıkça iç koyu bir oval büyür (sinirli/şaşkın biraz daha geniş). */
const KonusanAgiz: React.FC<{ ifade: Ifade; open: number }> = ({ ifade, open }) => {
  if (open < 0.08) return <Agiz ifade={ifade} />;
  const rx = ifade === 'saskin' ? 14 : ifade === 'sinirli' ? 20 : 17;
  return <ellipse cx={200} cy={274} rx={rx} ry={4 + open * 15} fill={INK} />;
};

const Agiz: React.FC<{ ifade: Ifade }> = ({ ifade }) => {
  switch (ifade) {
    case 'mutlu':
      return <path d="M172 266 Q200 290 228 266" />;
    case 'saskin':
      return <ellipse cx={200} cy={276} rx={14} ry={18} fill={INK} />;
    case 'sinirli':
      return <path d="M174 282 Q200 266 226 282" />;
    case 'utanmis':
      return <path d="M178 276 q8 -6 14 0 q8 6 14 0 q6 -6 12 0" />;
    case 'goz-devirme':
      return <path d="M180 278 L222 272" />;
    case 'gulme':
      return <path d="M166 262 Q200 312 234 262 Z" fill="#FFFFFF" />;
  }
};
