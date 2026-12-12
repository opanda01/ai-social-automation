import { useStrings } from '../../strings';
import React from 'react';
import { interpolate } from 'remotion';
import { storyTheme as T } from '../../themes/psikoloji';
import { Ink } from './Art';
import type { Sahne, SahneOge } from './props';

/**
 * Sahne Kutusu: senaryodaki `sahne` tarifini (öğe listesi) eski kâğıt çizgi stiliyle çizer.
 * Çizim alanı 960×820. Sahne dolu başlar; yalnızca yeni gelen tek öğe kalemle tamamlanır. Deniz, gemi, siren, nota gibi öğeler çizildikten sonra da hareket eder.
 * Kendi çizimimiz; başka hesapların karakterleri örnek alınmaz.
 */
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const C = {
  sea: '#B7C4B0',
  wood: '#C9A878',
  woodDark: '#A8855A',
  sail: T.card,
  rope: '#8A6A3A',
  rock: '#C4B590',
  wax: '#E8D27A',
  feather: '#D8CBAA',
  tunic: { bordo: T.accent, kum: '#E2D3AF', yesil: '#A3AE86', mavi: '#93A9BA', mor: '#9C7FA0' },
  gold: '#E3B34A',
} as const;

type Base = Omit<SahneOge, 'ic'>;
/** ts: öğenin sahneye girdiği an (sn); null = baştan hazır. */
type Ctx = { t: number; still: boolean; ts: number | null };
/** Çizgi ilerlemesi: yalnızca yeni giren öğe, yarı çizili başlayıp 0,4 sn'de tamamlanır. */
const drawOf = (c: Ctx) => (c.still || c.ts === null ? 1 : interpolate(c.t, [c.ts, c.ts + 0.4], [0.5, 1], clamp));
const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

const place = (o: Base, defY = 600) => ({ x: o.x ?? 480, y: o.y ?? defY, s: o.s ?? 1, f: o.flip ? -1 : 1 });

/* --------------------------------- Dekor --------------------------------- */

const Deniz: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const y = o.y ?? 470;
  const a = o.dalga ?? 1; // dalga yüksekliği ve hızı
  return (
    <g>
      {/* Kenardan kenara: çizim alanı 960 genişlikten geniş olabilir (svg overflow görünür, kutu keser) */}
      <rect x={-1200} y={y} width={3360} height={1200 - y} fill={a > 1.4 ? '#9FB0A6' : C.sea} opacity={0.55 * d} />
      <Ink d={`M-1200 ${y} L2160 ${y}`} draw={d} w={4} />
      {[0, 1, 2, 3, 4, 5].map((r) => {
        const yy = y + 44 + r * 56;
        const dx = -500 + Math.sin(t * 0.9 * a + r * 1.3) * 24 * a + (r % 2) * 40;
        return (
          <g key={r} transform={`translate(${dx} ${Math.sin(t * 1.7 * a + r) * 4 * (a - 1)})`}>
            <Ink d={`M0 ${yy} q 35 ${-20 * a} 70 0${' t 70 0'.repeat(30)}`} draw={d} w={4} color={T.inkSoft} />
          </g>
        );
      })}
    </g>
  );
};

const Gunes: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s } = place(o, 150);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r={62} fill={T.sun} opacity={0.2 * d} />
      <Ink d="M0 -50 A50 50 0 1 1 -0.1 -50" draw={d} w={6} fill={T.sun} opacity={0.4} />
      <g transform={`rotate(${t * 6})`}>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          const r2 = 88 + (i % 2) * 14;
          return <Ink key={i} d={`M${66 * Math.cos(a)} ${66 * Math.sin(a)} L${r2 * Math.cos(a)} ${r2 * Math.sin(a)}`} draw={d} w={5} />;
        })}
      </g>
    </g>
  );
};

const Bulut: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 160);
  return (
    <g transform={`translate(${x + Math.sin(t * 0.3) * 18} ${y}) scale(${s * f} ${s})`}>
      <Ink d="M-80 22 C -112 22 -112 -20 -70 -20 C -70 -56 -10 -62 4 -30 C 24 -62 84 -46 72 -10 C 112 -10 112 26 80 22 Z" draw={d} w={5} fill={C.sail} />
    </g>
  );
};

/** Fırtına: gökyüzünü karartır, yağmur çizgileri ve ara sıra şimşek. Yakınlaşmayan gökyüzü katmanıdır. */
const Firtina: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const y = o.y ?? 470;
  const flash = Math.max(0, Math.sin(t * 2.3) * Math.sin(t * 5.1) - 0.78) * 4; // kısa parlamalar
  return (
    <g>
      <rect x={-1200} y={-1200} width={3360} height={1200 + y} fill={T.ink} opacity={0.3 * d} />
      {[0, 1, 2].map((k) => (
        <Ink key={k} d={`M${120 + k * 330} ${90 + (k % 2) * 40} C ${60 + k * 330} 90, ${60 + k * 330} 20, ${140 + k * 330} 30 C ${150 + k * 330} -20, ${260 + k * 330} -10, ${260 + k * 330} 40 C ${330 + k * 330} 40, ${330 + k * 330} 110, ${260 + k * 330} 110 Z`} draw={d} w={5} fill={T.inkSoft} opacity={0.7} />
      ))}
      {Array.from({ length: 16 }, (_, i) => {
        const x = (i * 67 + t * 160) % 1000;
        const yy = ((i * 131 + t * 520) % (y + 60)) - 30;
        return <path key={i} d={`M${x} ${yy} l -14 30`} stroke={T.inkSoft} strokeWidth={3} strokeLinecap="round" opacity={0.55 * d} />;
      })}
      <rect x={-1200} y={-1200} width={3360} height={1200 + y} fill="#FFF8E0" opacity={Math.min(0.5, flash)} />
    </g>
  );
};

const Dag: React.FC<{ o: Base; d: number }> = ({ o, d }) => {
  const { x, y, s, f } = place(o, 470);
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      <Ink d="M-300 0 L-190 -90 L-120 -40 L-20 -140 L90 -30 L150 -70 L300 0 Z" draw={d} w={4} fill={T.paperDark} opacity={0.7} />
    </g>
  );
};

const Kayalik: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 560);
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      <Ink d="M-130 0 L-100 -76 L-66 -34 L-24 -118 L18 -44 L52 -92 L96 0 Z" draw={d} w={6} fill={o.altin ? C.gold : C.rock} />
      <Ink d="M-24 -118 L-10 -60 M52 -92 L40 -40 M-100 -76 L-86 -30" draw={d} w={3} color={T.inkSoft} />
      <g transform={`translate(${Math.sin(t * 1.4) * 6} 0)`}>
        <Ink d={`M-150 10 q 20 -16 40 0${' t 40 0'.repeat(6)}`} draw={d} w={4} color={T.inkSoft} />
      </g>
    </g>
  );
};

const Tahta: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 640);
  return (
    <g transform={`translate(${x} ${y + Math.sin(t * 1.6 + x) * 4}) rotate(${(o.egim ?? -8) + Math.sin(t * 1.2 + x) * 3}) scale(${s * f} ${s})`}>
      <Ink d="M-62 -9 L58 -13 L66 -3 L58 3 L62 9 L-58 13 Z" draw={d} w={4} fill={C.wood} />
      <Ink d="M-40 -2 L30 -4" draw={d} w={2} color={C.woodDark} />
    </g>
  );
};

/** Martı: kanat çırparak küçük bir daire çizer. */
const Marti: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 200);
  const k = Math.sin(t * 7 + x) * 16;
  return (
    <g transform={`translate(${x + Math.sin(t * 0.7 + x) * 40} ${y + Math.cos(t * 0.9 + x) * 14}) scale(${s * f} ${s})`}>
      <Ink d={`M-52 ${-k} Q-24 ${-26 - k / 2} 0 0 Q24 ${-26 - k / 2} 52 ${-k}`} draw={d} w={6} />
      <ellipse cx={0} cy={3} rx={11} ry={7} fill={C.sail} stroke={T.ink} strokeWidth={3} opacity={d} />
      <path d="M10 2 L22 5 L10 8 Z" fill={C.wood} opacity={d} />
    </g>
  );
};

/** Balık: 2,6 saniyede bir sudan yay çizerek sıçrar, arada görünmez. */
const Balik: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 700);
  const faz = ((t + (x % 7) * 0.4) % 2.6) / 1.1;
  if (faz > 1) return null;
  const dx = (faz - 0.5) * 150 * f;
  const dy = -Math.sin(faz * Math.PI) * 110;
  return (
    <g transform={`translate(${x + dx} ${y + dy}) rotate(${(faz - 0.5) * 120 * f}) scale(${s * f} ${s})`} opacity={d}>
      <path d="M-36 0 C-14 -26 26 -20 40 0 C26 20 -14 26 -36 0 Z" fill={C.tunic.mavi} stroke={T.ink} strokeWidth={4} />
      <path d="M-34 0 L-60 -18 L-55 0 L-60 18 Z" fill={C.tunic.mavi} stroke={T.ink} strokeWidth={4} strokeLinejoin="round" />
      <circle cx={24} cy={-4} r={4} fill={T.ink} />
    </g>
  );
};

/* --------------------------------- Gemi --------------------------------- */

const Gemi: React.FC<{ o: SahneOge; c: Ctx }> = ({ o, c }) => {
  const { x, y, s, f } = place(o, 520);
  const d = drawOf(c);
  const sail = o.yelken !== false && !o.kirik;
  const sallan = o.sallan ?? 0;
  const tilt = (o.egim ?? 0) + (o.kirik ? 0 : Math.sin(c.t * (1.3 + sallan * 0.25)) * (1.8 + sallan));
  return (
    <g transform={`translate(${x} ${y + Math.sin(c.t * 1.3 + 1) * (5 + sallan * 2.5)}) rotate(${tilt}) scale(${s * f} ${s})`}>
      {/* Direk */}
      <Ink d={o.kirik ? 'M0 -34 L0 -170 L9 -182 L-5 -192' : 'M0 -34 L0 -320'} draw={d} w={9} />
      {sail && (
        <>
          <Ink d="M-108 -300 L108 -300 L100 -130 C 40 -112, -40 -112, -100 -130 Z" draw={d} w={5} fill={C.sail} />
          <Ink d="M-104 -215 C -40 -198, 40 -198, 104 -215" draw={d} w={5} color={T.accent} />
          <Ink d="M-122 -304 L122 -304" draw={d} w={8} />
        </>
      )}
      {/* Gövde */}
      <Ink d="M-190 -34 L200 -34 C 180 30, 110 60, 0 60 C -110 60, -160 30, -190 -34 Z" draw={d} w={6} fill={C.wood} />
      <Ink d="M-168 -8 C -60 4, 90 4, 182 -8" draw={d} w={3} color={C.woodDark} />
      <Ink d="M200 -34 C 228 -54 230 -88 208 -100" draw={d} w={6} />
      <Ink d="M-190 -34 L-206 -62" draw={d} w={6} />
      {/* İçindekiler: güverte y=0 */}
      <g transform="translate(0 -34)">{o.ic?.map((k, i) => <Oge key={i} o={k} c={c} />)}</g>
    </g>
  );
};

const Ada: React.FC<{ o: SahneOge; c: Ctx }> = ({ o, c }) => {
  const { x, y, s, f } = place(o, 520);
  const d = drawOf(c);
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      <Ink d="M-270 0 C -250 -90 -160 -150 -60 -168 C 20 -200 130 -160 200 -90 C 240 -60 272 -20 284 0 Z" draw={d} w={6} fill={C.rock} />
      <Ink d="M-130 -96 L-96 -58 M70 -126 L116 -80 M150 -52 L192 -20 M-190 -40 L-150 -20" draw={d} w={4} color={T.inkSoft} />
      {o.ic?.map((k, i) => <Oge key={i} o={k} c={c} />)}
    </g>
  );
};

/* --------------------------------- Figürler --------------------------------- */

const Nota: React.FC<{ d: number }> = ({ d }) => (
  <g>
    <ellipse cx={0} cy={0} rx={10} ry={7.5} fill={T.accent} opacity={d} transform="rotate(-20)" />
    <Ink d="M9 -2 L9 -38 q 14 4 12 20" draw={d} w={4} color={T.accent} />
  </g>
);

const Notalar: React.FC<{ o: Base; c: Ctx }> = ({ o, c }) => {
  const { x, y, s, f } = place(o, 400);
  const d = drawOf(c);
  // egim: notaların aktığı yön (0 = yukarı, 90 = sağa, 180 = aşağı). Nota çizimi dönmez, yalnızca yolu döner.
  const a = ((o.egim ?? 0) * Math.PI) / 180;
  const dir = { x: Math.sin(a), y: -Math.cos(a) };
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      {[0, 1, 2].map((k) => {
        const ph = (c.t * 0.7 + k / 3) % 1;
        const side = k * 62 - 62 + Math.sin(c.t * 2 + k * 2) * 14; // akışa dik yayılma
        return (
          <g key={k} transform={`translate(${dir.x * ph * 170 - dir.y * side} ${dir.y * ph * 170 + dir.x * side}) scale(${1.1})`} opacity={Math.sin(Math.PI * ph)}>
            <Nota d={d} />
          </g>
        );
      })}
    </g>
  );
};

const Siren: React.FC<{ o: Base; c: Ctx }> = ({ o, c }) => {
  const { x, y, s, f } = place(o, 520);
  const d = drawOf(c);
  const tun = C.tunic[o.renk ?? 'mavi'];
  const mouth = 4 + 3.5 * Math.abs(Math.sin(c.t * 5));
  const ucus = !!o.ucus;
  const flap = Math.sin(c.t * (ucus ? 7 : 2.2)) * (ucus ? 12 : 3);
  // Uçan siren gemiye (x≈480) doğru süzülür ve hafifçe iner
  const drift = ucus ? { dx: (480 - x) * 0.07 * Math.min(c.t, 3), dy: Math.sin(c.t * 3) * 8 + 10 * Math.min(c.t, 3) } : { dx: 0, dy: 0 };
  return (
    <g transform={`translate(${x + drift.dx} ${y + drift.dy}) scale(${s * f} ${s})`}>
      {/* Kanatlar */}
      <g transform={`rotate(${-flap} -34 -80)`}>
        <Ink d="M-34 -84 C -112 -126 -146 -58 -98 -12 C -80 -30 -60 -50 -34 -60 Z" draw={d} w={5} fill={C.feather} />
        <Ink d="M-100 -52 L-56 -56 M-92 -34 L-52 -46" draw={d} w={3} />
      </g>
      <g transform={`rotate(${flap} 34 -80)`}>
        <Ink d="M34 -84 C 112 -126 146 -58 98 -12 C 80 -30 60 -50 34 -60 Z" draw={d} w={5} fill={C.feather} />
        <Ink d="M100 -52 L56 -56 M92 -34 L52 -46" draw={d} w={3} />
      </g>
      {/* Kuş gövdesi */}
      <Ink d="M-44 0 C -56 -50 -34 -92 0 -98 C 34 -92 56 -50 44 0 Z" draw={d} w={5} fill={C.feather} />
      <Ink d="M-24 -18 q 10 12 20 0 M6 -18 q 10 12 20 0 M-9 -46 q 10 12 20 0" draw={d} w={3} />
      {!ucus && <Ink d="M-16 0 L-20 14 L-8 14 M16 0 L20 14 L8 14" draw={d} w={4} />}
      {/* Gövde ve baş */}
      <Ink d="M-24 -150 L24 -150 L30 -92 L-30 -92 Z" draw={d} w={5} fill={tun} />
      <Ink d="M-24 -146 C -64 -134 -50 -96 -76 -62" draw={d} w={5} />
      <Ink d="M24 -146 C 64 -134 50 -96 76 -62" draw={d} w={5} />
      <Ink d="M0 -202 A26 26 0 1 1 -0.1 -202" draw={d} w={5} fill={T.paper} />
      <Ink d="M-27 -170 C -28 -216 28 -216 27 -170 C 20 -190 -20 -190 -27 -170 Z" draw={d} w={4} fill={T.ink} opacity={0.65} />
      <Ink d="M-27 -172 C -64 -150 -56 -110 -82 -78 M27 -172 C 64 -150 56 -110 82 -78" draw={d} w={5} />
      <Ink d="M-14 -178 q 5 -6 10 0 M4 -178 q 5 -6 10 0" draw={d} w={3} />
      <ellipse cx={0} cy={-162} rx={6} ry={mouth} fill={T.ink} opacity={d} />
    </g>
  );
};

type Face = NonNullable<SahneOge['yuz']>;
const Yuz: React.FC<{ yuz: Face; d: number }> = ({ yuz, d }) => {
  const big = yuz === 'korku';
  return (
    <g>
      {yuz === 'sevinc' ? (
        <Ink d="M-15 -214 q 5 -8 10 0 M5 -214 q 5 -8 10 0" draw={d} w={4} />
      ) : (
        <>
          <circle cx={-10} cy={-216} r={big ? 5 : 3.8} fill={T.ink} opacity={d} />
          <circle cx={10} cy={-216} r={big ? 5 : 3.8} fill={T.ink} opacity={d} />
        </>
      )}
      {yuz === 'agir' && <Ink d="M-18 -229 L-4 -222 M18 -229 L4 -222" draw={d} w={4} />}
      {yuz === 'ciddi' && <Ink d="M-17 -227 L-4 -225 M17 -227 L4 -225" draw={d} w={4} />}
      {yuz === 'korku' && <Ink d="M-18 -230 L-5 -235 M18 -230 L5 -235" draw={d} w={4} />}
      {yuz === 'ofke' && <Ink d="M-20 -234 L-4 -222 M20 -234 L4 -222" draw={d} w={5} />}
      {yuz === 'uzgun' && <Ink d="M-18 -224 L-4 -230 M18 -224 L4 -230" draw={d} w={4} />}
      {yuz === 'sakin' ? (
        <Ink d="M-8 -200 Q0 -194 8 -200" draw={d} w={4} />
      ) : yuz === 'sevinc' ? (
        <Ink d="M-11 -203 Q0 -188 11 -203 Z" draw={d} w={4} fill={T.ink} opacity={0.8} />
      ) : yuz === 'uzgun' ? (
        <Ink d="M-8 -194 Q0 -202 8 -194" draw={d} w={4} />
      ) : yuz === 'ofke' ? (
        <Ink d="M-10 -199 L10 -199 M-5 -202 L-5 -196 M0 -202 L0 -196 M5 -202 L5 -196" draw={d} w={3} />
      ) : yuz === 'ciddi' ? (
        <Ink d="M-8 -199 L8 -199" draw={d} w={4} />
      ) : (
        <ellipse cx={0} cy={-198} rx={big ? 6 : 7} ry={big ? 8 : 6} fill={T.ink} opacity={d} />
      )}
    </g>
  );
};

/* ------------------------------ Eşyalar (elde ya da tek başına) ------------------------------ */

type EsyaTur = NonNullable<SahneOge['tutar']>;
/** Eşya, orijinde ortalı ~60 birimlik çizilir. altin: altına dönmüş hâli. */
const Esya: React.FC<{ tur: EsyaTur; d: number; altin?: boolean; t: number }> = ({ tur, d, altin, t }) => {
  const g = (normal: string) => (altin ? C.gold : normal);
  const kum = 16 - 12 * ((t * 0.25) % 1);
  return (
    <g>
      {tur === 'tac' && (
        <>
          <Ink d="M-32 16 L-32 -14 L-16 0 L0 -22 L16 0 L32 -14 L32 16 Z" draw={d} w={5} fill={C.gold} />
          <circle cx={0} cy={-2} r={5} fill={T.accent} opacity={d} />
        </>
      )}
      {tur === 'kumsaati' && (
        <>
          <Ink d="M-22 -34 L22 -34 L3 0 L22 34 L-22 34 L-3 0 Z" draw={d} w={5} fill={C.sail} />
          <path d={`M-14 28 L14 28 L4 ${kum} L-4 ${kum} Z`} fill={C.gold} opacity={d} />
          <Ink d="M-26 -36 L26 -36 M-26 36 L26 36" draw={d} w={7} color={C.woodDark} />
        </>
      )}
      {tur === 'parsomen' && (
        <>
          <Ink d="M-30 -22 L30 -22 L30 22 L-30 22 Z" draw={d} w={3.5} fill={C.sail} />
          <Ink d="M-20 -10 L20 -10 M-20 0 L20 0 M-20 10 L8 10" draw={d} w={2.5} color={T.inkSoft} />
          <Ink d="M-30 -25 C -43 -25 -43 25 -30 25 C -37 12 -37 -12 -30 -25 Z" draw={d} w={3.5} fill="#E8DCC0" />
          <Ink d="M30 -25 C 43 -25 43 25 30 25 C 37 12 37 -12 30 -25 Z" draw={d} w={3.5} fill="#E8DCC0" />
        </>
      )}
      {tur === 'elma' && (
        <>
          <Ink d="M0 -20 C 26 -32 40 4 22 26 C 12 38 -12 38 -22 26 C -40 4 -26 -32 0 -20 Z" draw={d} w={5} fill={g(T.accent)} />
          <Ink d="M0 -20 L4 -34 M4 -30 q 14 -10 22 -2" draw={d} w={4} color={altin ? T.ink : '#5E7A3A'} />
        </>
      )}
      {tur === 'kalkan' && (
        <>
          <Ink d="M0 -40 A40 40 0 1 1 -0.1 -40" draw={d} w={6} fill={g(C.wood)} />
          <circle cx={0} cy={0} r={11} fill={C.woodDark} stroke={T.ink} strokeWidth={4} opacity={d} />
          <Ink d="M0 -36 L0 -14 M0 14 L0 36 M-36 0 L-14 0 M14 0 L36 0" draw={d} w={3} color={T.inkSoft} />
        </>
      )}
      {tur === 'kadeh' && (
        <>
          <Ink d="M-26 -32 L26 -32 C 26 4, 10 14, 0 14 C -10 14, -26 4, -26 -32 Z" draw={d} w={5} fill={g(C.sail)} />
          <Ink d="M0 14 L0 34 M-18 36 L18 36" draw={d} w={5} />
          {!altin && <Ink d="M-22 -18 L22 -18" draw={d} w={3} color={C.sea} />}
        </>
      )}
      {tur === 'ekmek' && (
        <>
          <Ink d="M-42 8 C -48 -26 -14 -34 0 -34 C 14 -34 48 -26 42 8 C 30 24 -30 24 -42 8 Z" draw={d} w={5} fill={g('#D8A867')} />
          <Ink d="M-20 -24 L-12 4 M0 -28 L4 8 M20 -24 L22 4" draw={d} w={3} color={altin ? T.ink : C.woodDark} />
        </>
      )}
      {altin && (
        <g opacity={d * (0.5 + 0.5 * Math.sin(t * 6))}>
          <Ink d="M30 -40 L30 -24 M22 -32 L38 -32" draw={d} w={4} color="#FFF3B8" />
          <Ink d="M-34 -30 L-34 -18 M-40 -24 L-28 -24" draw={d} w={3} color="#FFF3B8" />
        </g>
      )}
    </g>
  );
};

const Denizci: React.FC<{ o: Base; c: Ctx }> = ({ o, c }) => {
  const { x, y, s, f } = place(o, 520);
  const d = drawOf(c);
  const poz = o.poz ?? 'dik';
  const yuz = o.yuz ?? 'sakin';
  const tun = C.tunic[o.renk ?? 'kum'];
  const wob = Math.sin(c.t * 7) * 3; // işaret/çekme hareketi
  const lean = (o.egim ?? 0) + (poz === 'ip' ? -6 + Math.sin(c.t * 4) * 2 : poz === 'cabala' ? Math.sin(c.t * 13) * 4 : poz === 'bas' ? Math.sin(c.t * 2.5) * 2 : 0);
  const kos = poz === 'kollar' ? Math.abs(Math.sin(c.t * 9)) * 10 : 0; // sevinçle zıplama
  return (
    <g transform={`translate(${x} ${y - kos}) scale(${s * f} ${s}) rotate(${lean})`}>
      <Ink d="M-16 -86 L-18 0 L-34 3 M16 -86 L18 0 L34 3" draw={d} w={6} />
      <Ink d="M-32 -176 L32 -176 L40 -80 L-40 -80 Z" draw={d} w={5} fill={tun} />
      <Ink d="M-37 -112 L37 -112" draw={d} w={4} />
      {/* Kollar */}
      {poz === 'dik' && <Ink d="M-32 -166 L-44 -104 M32 -166 L44 -104" draw={d} w={6} />}
      {poz === 'isaret' && (
        <>
          <Ink d="M-32 -166 L-44 -104" draw={d} w={6} />
          <Ink d={`M32 -166 L66 -208 L${58 + wob} -254`} draw={d} w={6} />
        </>
      )}
      {poz === 'balmumu' && (
        <>
          <Ink d="M-32 -166 L-44 -104" draw={d} w={6} />
          <Ink d="M32 -166 L62 -196 L34 -208" draw={d} w={6} />
          <circle cx={30} cy={-208} r={8} fill={C.wax} stroke={T.ink} strokeWidth={3} opacity={d} />
        </>
      )}
      {poz === 'ip' && (
        <>
          <Ink d={`M32 -166 L84 -138 L${128 + wob} -132`} draw={d} w={6} />
          <Ink d={`M32 -150 L82 -118 L${126 + wob} -122`} draw={d} w={6} />
          <Ink d={`M${126 + wob} -128 L 186 -122`} draw={d} w={9} color={C.rope} />
        </>
      )}
      {poz === 'bas' && <Ink d={`M-32 -166 L-64 -192 L${-34 + wob * 0.3} -248 M32 -166 L64 -192 L${34 - wob * 0.3} -248`} draw={d} w={6} />}
      {poz === 'kollar' && <Ink d={`M-32 -166 L-84 -212 L${-112 - wob} -264 M32 -166 L84 -212 L${112 + wob} -264`} draw={d} w={6} />}
      {poz === 'uzat' && (
        <>
          <Ink d="M-32 -166 L-44 -104" draw={d} w={6} />
          <Ink d={`M32 -166 L98 -152 L${150 + wob} -150`} draw={d} w={6} />
        </>
      )}
      {poz === 'yaz' && (
        <>
          <Ink d="M-32 -166 L-52 -130 L-24 -112" draw={d} w={6} />
          <Ink d={`M32 -166 L66 -134 L${92 + wob * 0.6} -120`} draw={d} w={6} />
          <Ink d={`M${92 + wob * 0.6} -120 l 14 -16`} draw={d} w={4} color={C.woodDark} />
        </>
      )}
      {poz === 'yika' && <Ink d={`M-32 -166 L-34 -112 L${-8 + wob * 0.8} -34 M32 -166 L34 -112 L${8 - wob * 0.8} -34`} draw={d} w={6} />}
      {poz === 'tut' && (
        <>
          <Ink d="M-32 -166 L-44 -104" draw={d} w={6} />
          <Ink d="M32 -166 L66 -150 L72 -186" draw={d} w={6} />
        </>
      )}
      {poz === 'korku' && <Ink d="M-32 -166 L-54 -200 L-30 -228 M32 -166 L54 -200 L30 -228" draw={d} w={6} />}
      {/* Çırpınma: kollar halatı arkadan zorluyor, gövde titriyor */}
      {poz === 'cabala' && <Ink d={`M-32 -166 L${-66 - wob} -130 L-52 -96 M32 -166 L${66 + wob} -134 L52 -98`} draw={d} w={6} />}
      {o.tutar && (
        <g transform={poz === 'tut' ? 'translate(72 -218) scale(0.85)' : 'translate(-62 -112) scale(0.8)'}>
          <Esya tur={o.tutar} d={d} altin={o.altin} t={c.t} />
        </g>
      )}
      {/* Baş */}
      <Ink d="M0 -240 A28 28 0 1 1 -0.1 -240" draw={d} w={5} fill={T.paper} />
      {o.sakal && <Ink d="M-25 -208 Q -27 -164 0 -158 Q 27 -164 25 -208" draw={d} w={4} fill="#D9C9A3" />}
      <Ink d="M-29 -224 C -30 -262 30 -262 29 -224 C 20 -240 -20 -240 -29 -224 Z" draw={d} w={4} fill={T.ink} opacity={0.7} />
      <Yuz yuz={yuz} d={d} />
      {o.tacli &&
        (o.renk === 'yesil' ? (
          <Ink d="M-30 -256 q 10 -14 18 -2 q 10 -14 18 0 q 10 -14 24 2" draw={d} w={6} color="#5E7A3A" />
        ) : (
          <Ink d="M-24 -262 L-26 -284 L-12 -272 L0 -292 L12 -272 L26 -284 L24 -262 Z" draw={d} w={4} fill={C.gold} />
        ))}
      {o.duman &&
        [0, 1, 2].map((k) => {
          const ph = (c.t * 0.9 + k / 3) % 1;
          return <circle key={k} cx={-24 + k * 24 + Math.sin(c.t * 3 + k) * 6} cy={-270 - ph * 90} r={10 + ph * 16} fill={T.inkSoft} opacity={(1 - ph) * 0.5 * d} />;
        })}
      {/* Halat sargısı */}
      {o.bagli && (
        <>
          <Ink d="M-42 -162 L42 -154 M-42 -136 L42 -128 M-42 -110 L42 -102" draw={d} w={9} color={C.rope} />
          <circle cx={20} cy={-132} r={7} fill={C.rope} opacity={d} />
        </>
      )}
    </g>
  );
};

/* ------------------------------ Kara ve iç mekân ------------------------------ */

const Zemin: React.FC<{ o: Base; d: number }> = ({ o, d }) => {
  const y = o.y ?? 640;
  return (
    <g>
      <rect x={-1200} y={y} width={3360} height={1200 - y} fill={T.paperDark} opacity={0.55 * d} />
      <Ink d={`M-1200 ${y} L2160 ${y}`} draw={d} w={4} />
      <Ink d={`M120 ${y + 40} L200 ${y + 38} M520 ${y + 56} L610 ${y + 54} M820 ${y + 36} L900 ${y + 38}`} draw={d} w={3} color={T.inkSoft} />
    </g>
  );
};

/** Hamam havuzu: dolu (0-1) su seviyesi; 0,92 üstünde kenardan taşar. ic: içindeki kişi (y=-8). */
const Kuvet: React.FC<{ o: SahneOge; c: Ctx }> = ({ o, c }) => {
  const { x, y, s, f } = place(o, 640);
  const d = drawOf(c);
  const dolu = o.dolu ?? 0.6;
  const wy = -20 - dolu * 92;
  const tasar = dolu > 0.92;
  const sl = Math.sin(c.t * 3) * 3;
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      {tasar && <ellipse cx={0} cy={4} rx={230} ry={16} fill={C.sea} opacity={0.6 * d} />}
      <Ink d="M-176 -120 L176 -120" draw={d} w={6} />
      {o.ic?.map((k, i) => <Oge key={i} o={k} c={c} />)}
      <path d={`M-152 ${wy + sl} q 25 -8 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 L152 -4 L-152 -4 Z`} fill="#C9D3C3" opacity={d} />
      <Ink d="M-176 -126 L-150 0 L150 0 L176 -126 Z" draw={d} w={7} fill={C.sail} opacity={0.35} />
      {tasar &&
        [0, 1, 2, 3, 4, 5].map((i) => {
          const side = i % 2 ? 1 : -1;
          const py = -120 + ((c.t * 260 + i * 55) % 124);
          return <ellipse key={i} cx={side * (172 - py * 0.17 + (i % 3) * 7)} cy={py} rx={4} ry={7} fill={C.sea} stroke={T.ink} strokeWidth={2} opacity={d} />;
        })}
    </g>
  );
};

/** Masa: üst yüzey y=-130; ic öğeleri masanın üstüne konur. Arkasındaki kişinin belden aşağısını örter. */
const Masa: React.FC<{ o: SahneOge; c: Ctx }> = ({ o, c }) => {
  const { x, y, s, f } = place(o, 640);
  const d = drawOf(c);
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      <Ink d="M-150 -112 L150 -112 L150 -30 L-150 -30 Z" draw={d} w={5} fill={C.woodDark} />
      <Ink d="M-140 -30 L-140 0 M140 -30 L140 0" draw={d} w={9} />
      <Ink d="M-176 -130 L176 -130 L176 -110 L-176 -110 Z" draw={d} w={6} fill={C.wood} />
      <g transform="translate(0 -130)">{o.ic?.map((k, i) => <Oge key={i} o={k} c={c} />)}</g>
    </g>
  );
};

const Cadir: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 640);
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      <Ink d="M-230 0 L0 -250 L230 0 Z" draw={d} w={6} fill={C.tunic.kum} />
      <Ink d="M-60 0 L0 -130 L60 0 Z" draw={d} w={5} fill={T.ink} opacity={0.8} />
      <Ink d={`M0 -250 L0 -300 M0 -300 L${46 + Math.sin(t * 3) * 6} -290 L0 -280`} draw={d} w={5} color={T.accent} />
      <Ink d="M-230 0 L-270 10 M230 0 L270 10" draw={d} w={4} color={T.inkSoft} />
    </g>
  );
};

/** Kandil: yanan alev titrer; dolu (0-1) alev büyüklüğü (düşük = sönmek üzere). */
const Kandil: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 560);
  const dolu = o.dolu ?? 1;
  const fl = (0.8 + 0.2 * Math.sin(t * 11) + 0.1 * Math.sin(t * 17)) * dolu;
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      <circle cx={0} cy={-52} r={(90 + Math.sin(t * 5) * 6) * (0.35 + 0.65 * dolu)} fill={T.sun} opacity={0.26 * d * (0.4 + 0.6 * dolu)} />
      <Ink d="M-22 -4 L22 -4 L16 -34 L-16 -34 Z" draw={d} w={5} fill={C.wood} />
      <Ink d="M-18 -34 C -22 -70 22 -70 18 -34" draw={d} w={4} fill={C.sail} opacity={0.5} />
      <path d={`M0 -34 C ${-14 * fl} -52 ${-8 * fl} ${-58 * fl - 8} 0 ${-78 * fl - 6} C ${8 * fl} ${-58 * fl - 8} ${14 * fl} -52 0 -34 Z`} fill={T.sun} stroke={T.ink} strokeWidth={3} opacity={d} />
      <Ink d="M-22 -4 L-30 0 L30 0 L22 -4" draw={d} w={4} />
    </g>
  );
};

/** Açık defter: sağ sayfadaki satırlar sırayla yazılır. */
const Defter: React.FC<{ o: Base; c: Ctx }> = ({ o, c }) => {
  const { x, y, s, f } = place(o, 560);
  const d = drawOf(c);
  return (
    <g transform={`translate(${x} ${y}) rotate(${o.egim ?? 0}) scale(${s * f} ${s})`}>
      <Ink d="M-132 -60 L-4 -48 L-4 44 L-132 32 Z" draw={d} w={5} fill={C.sail} />
      <Ink d="M4 -48 L132 -60 L132 32 L4 44 Z" draw={d} w={5} fill={C.sail} />
      <Ink d="M-112 -34 L-24 -28 M-112 -14 L-24 -8 M-112 6 L-24 12" draw={d} w={3} color={T.inkSoft} />
      {[0, 1, 2, 3].map((k) => {
        const w = c.still ? 1 : interpolate(c.t, [0.2 + k * 0.45, 0.2 + k * 0.45 + 0.5], [0, 1], clamp);
        return <Ink key={k} d={`M22 ${-30 + k * 18} L${22 + 92} ${-36 + k * 18}`} draw={w} w={3} color={T.ink} />;
      })}
    </g>
  );
};

const Ayna: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 640);
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      <Ink d="M0 -70 L0 0 M-44 0 L44 0" draw={d} w={7} />
      <Ink d="M0 -290 C 72 -290 78 -80 0 -76 C -78 -80 -72 -290 0 -290 Z" draw={d} w={8} fill="#DCE6E6" />
      <g transform={`translate(0 ${Math.sin(t * 1.5) * 2})`} opacity={d}>
        <circle cx={0} cy={-190} r={27} fill={T.paper} stroke={T.ink} strokeWidth={4} />
        <path d="M-27 -168 Q -28 -128 0 -122 Q 28 -128 27 -168" fill="#D9C9A3" stroke={T.ink} strokeWidth={3} />
        <circle cx={-9} cy={-194} r={3.5} fill={T.ink} />
        <circle cx={9} cy={-194} r={3.5} fill={T.ink} />
        <path d="M-7 -176 Q0 -171 7 -176" stroke={T.ink} strokeWidth={3} fill="none" />
      </g>
      <Ink d="M-30 -250 L-8 -272 M-18 -232 L10 -262" draw={d} w={3} color={C.sail} />
    </g>
  );
};

const KITAP_RENK = [T.accent, '#A3AE86', '#93A9BA', '#E2D3AF', C.wood, '#9C7FA0'];
const Raf: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 640);
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      <Ink d="M-180 -330 L180 -330 L180 0 L-180 0 Z" draw={d} w={7} fill={C.wood} opacity={0.35} />
      {[0, 1, 2].map((r) => (
        <g key={r} transform={`translate(0 ${-r * 110})`}>
          {Array.from({ length: 11 }, (_, k) => {
            const h = 60 + ((k * 37 + r * 23) % 36);
            return <rect key={k} x={-160 + k * 29} y={-h - 6} width={25} height={h} fill={KITAP_RENK[(k + r) % 6]} stroke={T.ink} strokeWidth={3} opacity={d} />;
          })}
          <Ink d="M-180 -4 L180 -4" draw={d} w={6} />
        </g>
      ))}
      <Ink d="M-120 -314 L-100 -298 M60 -318 L80 -302" draw={d * (0.6 + 0.4 * Math.sin(t * 4)) } w={3} color={C.sail} />
    </g>
  );
};

const Agac: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 640);
  const sway = Math.sin(t * 1.1 + x) * 1.5;
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      <Ink d="M-14 0 L-10 -150 L10 -150 L14 0 Z" draw={d} w={5} fill={C.wood} />
      <g transform={`rotate(${sway} 0 -150)`}>
        <Ink d="M-110 -150 C -140 -200 -100 -260 -50 -250 C -40 -310 50 -310 60 -250 C 120 -260 150 -190 110 -150 Z" draw={d} w={6} fill={o.altin ? C.gold : '#A3AE86'} />
        <Ink d="M-30 -200 L-10 -170 M40 -210 L60 -180" draw={d} w={3} color={T.inkSoft} />
      </g>
      {o.altin && <Ink d="M70 -280 L70 -258 M60 -269 L80 -269" draw={d * (0.5 + 0.5 * Math.sin(t * 6))} w={4} color="#FFF3B8" />}
    </g>
  );
};

/** Nehir: akan şerit. altin: sudaki altın pullar (güç suya karışıyor). */
const Nehir: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const y = o.y ?? 560;
  return (
    <g>
      <rect x={-1200} y={y} width={3360} height={190} fill="#A7BFC4" opacity={0.6 * d} />
      <Ink d={`M-1200 ${y} L2160 ${y}`} draw={d} w={4} />
      <Ink d={`M-1200 ${y + 190} L2160 ${y + 190}`} draw={d} w={4} />
      {[0, 1, 2].map((r) => (
        <g key={r} transform={`translate(${-500 - ((t * 90 + r * 47) % 140)} 0)`}>
          <Ink d={`M0 ${y + 40 + r * 52} q 35 -12 70 0${' t 70 0'.repeat(30)}`} draw={d} w={4} color={T.inkSoft} />
        </g>
      ))}
      {o.altin &&
        Array.from({ length: 8 }, (_, i) => {
          const px = ((i * 150 + t * 110) % 1100) - 60;
          const py = y + 30 + ((i * 41) % 130) + Math.sin(t * 3 + i) * 5;
          return <ellipse key={i} cx={px} cy={py} rx={9} ry={4} fill={C.gold} stroke={T.ink} strokeWidth={2} opacity={d * (1 - px / 1100)} />;
        })}
    </g>
  );
};

/** Harita: kesikli rota akar, sonda X işareti. egim: kâğıdın eğimi. */
const Harita: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 500);
  return (
    <g transform={`translate(${x} ${y}) rotate(${o.egim ?? -4}) scale(${s * f} ${s})`}>
      <Ink d="M-170 -110 L170 -120 L180 110 L-160 120 Z" draw={d} w={6} fill={C.sail} />
      <Ink d="M-120 60 C -90 20 -60 40 -30 0 M40 -50 C 70 -80 100 -50 120 -70" draw={d} w={3} color={T.inkSoft} />
      <Ink d="M-132 -70 L-118 -92 L-104 -70 M60 70 L76 44 L92 70" draw={d} w={4} color={T.inkSoft} />
      <path d="M-120 80 C -60 40 0 70 60 10 C 90 -20 110 -30 130 -60" stroke={T.accent} strokeWidth={6} fill="none" strokeLinecap="round" strokeDasharray="16 12" strokeDashoffset={-t * 26} opacity={d} />
      <Ink d="M118 -74 L142 -48 M142 -74 L118 -48" draw={d} w={8} color={T.accent} />
    </g>
  );
};

const Bayrak: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 640);
  const w1 = Math.sin(t * 4) * 12;
  const w2 = Math.sin(t * 4 + 1.4) * 12;
  return (
    <g transform={`translate(${x} ${y}) rotate(${o.egim ?? 0}) scale(${s * f} ${s})`}>
      <Ink d="M0 0 L0 -300" draw={d} w={8} />
      <Ink d={`M0 -292 Q 45 ${-292 + w1} 90 -292 T 180 -292 L180 -214 Q 135 ${-214 + w2} 90 -214 T 0 -214 Z`} draw={d} w={5} fill={C.tunic[o.renk ?? 'bordo']} />
    </g>
  );
};

/** Tek başına eşya: ekmek, kadeh, elma, kalkan, taç, kum saati, parşömen. */
const EsyaOge: React.FC<{ o: Base; c: Ctx; tur: EsyaTur }> = ({ o, c, tur }) => {
  const { x, y, s, f } = place(o, 560);
  const d = drawOf(c);
  return (
    <g transform={`translate(${x} ${y + Math.sin(c.t * 1.8 + x) * 3}) rotate(${o.egim ?? 0}) scale(${s * f} ${s})`}>
      <Esya tur={tur} d={d} altin={o.altin} t={c.t} />
    </g>
  );
};

/* ------------------------------ Mit mi Gerçek mi ------------------------------ */

const BEYIN = 'M-190 30 C -250 -20 -220 -120 -140 -130 C -130 -200 -30 -220 10 -175 C 60 -222 160 -195 165 -130 C 235 -125 260 -30 205 20 C 225 80 150 125 90 100 C 60 140 -20 135 -40 100 C -100 130 -175 95 -190 30 Z';

/** Beyin: dolu (0-1) soldan itibaren "çalışan" (renkli) kısım; renkli kısım hafifçe parlar. */
const Beyin: React.FC<{ o: SahneOge; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 400);
  const dolu = o.dolu ?? 1;
  const id = React.useId().replace(/:/g, '');
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f * (1 + Math.sin(t * 3) * 0.012)} ${s * (1 + Math.sin(t * 3) * 0.012)})`}>
      <clipPath id={id}>
        <rect x={-240} y={-230} width={480 * dolu} height={380} />
      </clipPath>
      <path d={BEYIN} fill={T.card} opacity={d} />
      <path d={BEYIN} fill="#D98C7A" opacity={d * (0.85 + 0.15 * Math.sin(t * 5))} clipPath={`url(#${id})`} />
      <Ink d={BEYIN} draw={d} w={8} />
      <Ink d="M-140 -130 C -90 -110 -100 -60 -150 -45 M10 -175 C -20 -120 40 -100 20 -50 C 0 -10 -60 -30 -80 10 M165 -130 C 110 -125 90 -90 110 -55 M205 20 C 160 -10 110 0 100 35 M-40 100 C -50 60 -10 45 30 60 M-190 30 C -150 50 -110 40 -100 10" draw={d} w={5} />
      <Ink d="M50 112 C 60 160 80 185 112 200" draw={d} w={14} />
      {o.kirik && <path d="M0 -222 L0 150" stroke={T.ink} strokeWidth={8} strokeDasharray="18 14" strokeLinecap="round" opacity={d} />}
    </g>
  );
};

const Klaket: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 560);
  const aci = -20 * Math.abs(Math.sin(t * 3));
  return (
    <g transform={`translate(${x} ${y}) scale(${s * f} ${s})`}>
      <Ink d="M-90 -40 L90 -40 L90 70 L-90 70 Z" draw={d} w={6} fill={T.inkSoft} />
      <g transform={`rotate(${aci} -90 -44)`}>
        <Ink d="M-90 -74 L90 -74 L90 -44 L-90 -44 Z" draw={d} w={6} fill={C.sail} />
        <Ink d="M-55 -72 L-75 -46 M-5 -72 L-25 -46 M45 -72 L25 -46" draw={d} w={12} />
      </g>
      <Ink d="M-62 -4 L62 -4 M-62 30 L30 30" draw={d} w={5} color={C.sail} />
    </g>
  );
};

const Kitap: React.FC<{ o: Base; d: number; t: number }> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 560);
  return (
    <g transform={`translate(${x} ${y + Math.sin(t * 1.8 + x) * 5}) rotate(${o.egim ?? -6}) scale(${s * f} ${s})`}>
      <Ink d="M-62 -82 L62 -82 L62 82 L-62 82 Z" draw={d} w={6} fill={C.tunic[o.renk ?? 'bordo']} />
      <Ink d="M-40 -82 L-40 82" draw={d} w={5} />
      <Ink d="M-16 -40 L40 -40 M-16 -16 L26 -16" draw={d} w={7} color={C.sail} />
    </g>
  );
};

/** Pasta dilimi: dolu (0-1) kadarı renkli; dilim ilk saniyede büyür. */
const Pasta: React.FC<{ o: Base; c: Ctx }> = ({ o, c }) => {
  const { x, y, s } = place(o, 400);
  const d = drawOf(c);
  const oran = (o.dolu ?? 0.2) * (c.still ? 1 : ease((c.t - (c.ts ?? 0) - 0.2) / 0.9));
  const a = oran * Math.PI * 2;
  const R = 110;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r={R} fill={T.card} opacity={d} />
      {oran > 0.001 && <path d={`M0 0 L0 ${-R} A${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${R * Math.sin(a)} ${-R * Math.cos(a)} Z`} fill={T.accent} stroke={T.ink} strokeWidth={5} strokeLinejoin="round" />}
      <Ink d={`M0 ${-R} A${R} ${R} 0 1 1 -0.1 ${-R}`} draw={d} w={7} />
    </g>
  );
};

type ParcaProps = { o: SahneOge; d: number; t: number };

/** At nalı mıknatıs: uçlar aşağıda. */
const Miknatis: React.FC<ParcaProps> = ({ o, d, t }) => {
  const { x, y, s, f } = place(o, 420);
  return (
    <g transform={`translate(${x + Math.sin(t * 5) * 5 * f} ${y}) rotate(${o.egim ?? 0}) scale(${s * f} ${s})`}>
      <Ink d="M-80 80 L-80 -10 C -80 -115 80 -115 80 -10 L80 80 L36 80 L36 -10 C 36 -58 -36 -58 -36 -10 L-36 80 Z" draw={d} w={6} fill={C.tunic[o.renk ?? 'bordo']} />
      <Ink d="M-80 44 L-36 44 L-36 80 L-80 80 Z M36 44 L80 44 L80 80 L36 80 Z" draw={d} w={6} fill={C.sail} />
    </g>
  );
};

const Kalp: React.FC<ParcaProps> = ({ o, d, t }) => {
  const { x, y, s } = place(o, 300);
  const atis = s * (1 + Math.max(0, Math.sin(t * 6)) * 0.07);
  return (
    <g transform={`translate(${x} ${y}) scale(${atis})`}>
      <Ink d="M0 70 C -110 0 -100 -80 -46 -80 C -18 -80 0 -56 0 -36 C 0 -56 18 -80 46 -80 C 100 -80 110 0 0 70 Z" draw={d} w={7} fill={o.altin ? C.gold : T.accent} />
      {o.kirik && <path d="M0 -36 L-18 -4 L14 22 L0 70" stroke={C.sail} strokeWidth={10} fill="none" strokeLinejoin="round" opacity={d} />}
    </g>
  );
};

const Goz: React.FC<ParcaProps> = ({ o, d, t }) => {
  const { x, y, s } = place(o, 560);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <Ink d="M-90 0 C -45 -66 45 -66 90 0 C 45 66 -45 66 -90 0 Z" draw={d} w={7} fill={C.sail} />
      <g transform={`translate(${Math.sin(t * 2) * 14} 0)`} opacity={d}>
        <circle r={28} fill="#93A9BA" stroke={T.ink} strokeWidth={5} />
        <circle r={12} fill={T.ink} />
      </g>
    </g>
  );
};

const Kulak: React.FC<ParcaProps> = ({ o, d, t }) => {
  const { x, y, s } = place(o, 560);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <Ink d="M-30 40 C -70 -10 -50 -80 8 -78 C 66 -74 62 -4 30 20 C 12 34 22 70 -8 76 C -28 78 -34 62 -30 40 Z" draw={d} w={7} fill="#E8C3A8" />
      <Ink d="M-18 -4 C -30 -52 36 -60 34 -20 C 32 2 4 0 6 28" draw={d} w={5} />
      {[0, 1].map((k) => (
        <path key={k} d={`M${-70 - k * 26} ${-34 - k * 10} q -22 34 0 ${68 + k * 20}`} stroke={T.ink} strokeWidth={5} fill="none" strokeLinecap="round" opacity={d * (0.4 + 0.6 * Math.max(0, Math.sin(t * 6 - k)))} />
      ))}
    </g>
  );
};

const El: React.FC<ParcaProps> = ({ o, d, t }) => {
  const { x, y, s } = place(o, 560);
  return (
    <g transform={`translate(${x} ${y}) rotate(${Math.sin(t * 3) * 6}) scale(${s})`}>
      <Ink d="M-40 76 L-40 20 L-76 -14 C -84 -30 -64 -40 -52 -28 L-34 -8 L-34 -62 C -34 -80 -14 -80 -14 -62 L-12 -20 L-10 -76 C -10 -94 12 -94 12 -76 L12 -20 L18 -64 C 20 -82 40 -78 38 -60 L34 -12 L46 -40 C 54 -56 72 -46 66 -30 L46 36 L40 76 Z" draw={d} w={6} fill="#E8C3A8" />
    </g>
  );
};

/** Takvim yaprağı: sayi gün; her değişimde yaprak hafifçe zıplar. */
const Takvim: React.FC<ParcaProps> = ({ o, d, t }) => {
  const strings = useStrings();
  const { x, y, s, f } = place(o, 400);
  return (
    <g transform={`translate(${x} ${y + Math.sin(t * 2) * 5}) rotate(${(o.egim ?? 0) * f}) scale(${s})`}>
      <Ink d="M-120 -110 L120 -110 L120 120 L-120 120 Z" draw={d} w={7} fill={C.sail} />
      <Ink d="M-120 -110 L120 -110 L120 -52 L-120 -52 Z" draw={d} w={7} fill={T.accent} />
      <Ink d="M-60 -132 L-60 -88 M60 -132 L60 -88" draw={d} w={12} />
      <text x={0} y={62} textAnchor="middle" fontSize={118} fontWeight={700} fontFamily={T.body} fill={T.ink} opacity={d}>
        {o.sayi ?? ''}
      </text>
      <text x={0} y={102} textAnchor="middle" fontSize={34} fontFamily={T.body} fill={T.inkSoft} opacity={d}>
        {strings.day}
      </text>
    </g>
  );
};

/* ------------------------------ Dağıtıcı ------------------------------ */

const Oge: React.FC<{ o: SahneOge; c: Ctx }> = ({ o, c }) => {
  const d = drawOf(c);
  switch (o.t) {
    case 'deniz':
      return <Deniz o={o} d={d} t={c.t} />;
    case 'marti':
      return <Marti o={o} d={d} t={c.t} />;
    case 'balik':
      return <Balik o={o} d={d} t={c.t} />;
    case 'gunes':
      return <Gunes o={o} d={d} t={c.t} />;
    case 'bulut':
      return <Bulut o={o} d={d} t={c.t} />;
    case 'firtina':
      return <Firtina o={o} d={d} t={c.t} />;
    case 'dag':
      return <Dag o={o} d={d} />;
    case 'gemi':
      return <Gemi o={o} c={c} />;
    case 'ada':
      return <Ada o={o} c={c} />;
    case 'kayalik':
      return <Kayalik o={o} d={d} t={c.t} />;
    case 'tahta':
      return <Tahta o={o} d={d} t={c.t} />;
    case 'siren':
      return <Siren o={o} c={c} />;
    case 'denizci':
      return <Denizci o={o} c={c} />;
    case 'notalar':
      return <Notalar o={o} c={c} />;
    case 'zemin':
      return <Zemin o={o} d={d} />;
    case 'kuvet':
      return <Kuvet o={o} c={c} />;
    case 'masa':
      return <Masa o={o} c={c} />;
    case 'cadir':
      return <Cadir o={o} d={d} t={c.t} />;
    case 'kandil':
      return <Kandil o={o} d={d} t={c.t} />;
    case 'defter':
      return <Defter o={o} c={c} />;
    case 'ayna':
      return <Ayna o={o} d={d} t={c.t} />;
    case 'raf':
      return <Raf o={o} d={d} t={c.t} />;
    case 'agac':
      return <Agac o={o} d={d} t={c.t} />;
    case 'nehir':
      return <Nehir o={o} d={d} t={c.t} />;
    case 'harita':
      return <Harita o={o} d={d} t={c.t} />;
    case 'bayrak':
      return <Bayrak o={o} d={d} t={c.t} />;
    case 'beyin':
      return <Beyin o={o} d={d} t={c.t} />;
    case 'klaket':
      return <Klaket o={o} d={d} t={c.t} />;
    case 'kitap':
      return <Kitap o={o} d={d} t={c.t} />;
    case 'pasta':
      return <Pasta o={o} c={c} />;
    case 'miknatis':
      return <Miknatis o={o} d={d} t={c.t} />;
    case 'kalp':
      return <Kalp o={o} d={d} t={c.t} />;
    case 'goz':
      return <Goz o={o} d={d} t={c.t} />;
    case 'kulak':
      return <Kulak o={o} d={d} t={c.t} />;
    case 'el':
      return <El o={o} d={d} t={c.t} />;
    case 'takvim':
      return <Takvim o={o} d={d} t={c.t} />;
    case 'ekmek':
    case 'kadeh':
    case 'elma':
    case 'kalkan':
    case 'tac':
    case 'kumsaati':
    case 'parsomen':
      return <EsyaOge o={o} c={c} tur={o.t} />;
  }
};

const gok = (o: SahneOge) => o.t === 'gunes' || o.t === 'bulut' || o.t === 'firtina';

/* ------------------------------ Planlar (kamera ve değişim) ------------------------------ */

type Cam = { x: number; y: number; zoom: number };
const GENEL_PLAN: Cam = { x: 480, y: 440, zoom: 1.15 };

/** Kamera: `at` anında hızlı bir itişle (0,3 sn) yeni çerçeveye geçer. */
function kameraAt(sahne: Sahne, t: number): Cam {
  const keys = [{ at: 0, k: sahne.kamera ?? GENEL_PLAN }];
  for (const p of sahne.planlar ?? []) if (p.kamera) keys.push({ at: p.at, k: p.kamera });
  keys.sort((a, b) => a.at - b.at);
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1]!.at <= t) i++;
  const cur = keys[i]!;
  const prv = keys[Math.max(0, i - 1)]!;
  const e = i === 0 ? 1 : ease((t - cur.at) / 0.3);
  return { x: prv.k.x + (cur.k.x - prv.k.x) * e, y: prv.k.y + (cur.k.y - prv.k.y) * e, zoom: prv.k.zoom + (cur.k.zoom - prv.k.zoom) * e };
}

type Item = { o: SahneOge; ts: number | null };
/** t anında geçerli öğe listesi: planlardaki `degistir` ve `ekle` uygulanmış hâli. */
function ogelerAt(sahne: Sahne, t: number, yeni: number): Item[] {
  const items: Item[] = sahne.ogeler.map((o, i) => ({ o: structuredClone(o), ts: i === yeni ? 0 : null }));
  for (const p of [...(sahne.planlar ?? [])].sort((a, b) => a.at - b.at)) {
    if (p.at > t) break;
    for (const dg of p.degistir ?? []) {
      const { i, j, ...rest } = dg;
      const ana = items[i]?.o;
      const hedef = j === undefined ? ana : ana?.ic?.[j];
      if (hedef) Object.assign(hedef, rest);
    }
    for (const e of p.ekle ?? []) items.push({ o: e, ts: p.at });
  }
  return items;
}

/**
 * f: sahne içi kare, dur: sahne süresi (kare). still: kapak/döngü karesi: her şey çizili, hareket 0. saniyede dondurulmuş
 * (kapağın ilk karesiyle aynı görünür, döngü kopmaz). giris: kapak için ilk saniyede hızlı yakınlaşma (%100 → %115).
 */
export const SahneArt: React.FC<{ sahne: Sahne; prev?: Sahne; f: number; dur: number; fps: number; still?: boolean; giris?: boolean }> = ({ sahne, prev, f, dur, fps, still, giris }) => {
  // Önceki sahnede olmayan ilk öğe (varsa) kalemle tamamlanır; geri kalanı hazır durur
  const yeni = prev ? sahne.ogeler.findIndex((o) => !prev.ogeler.some((p) => p.t === o.t)) : -1;
  const t = still ? 0 : f / fps;
  const k = still ? (sahne.kamera ?? GENEL_PLAN) : kameraAt(sahne, t);
  const zoom = still ? 1 : giris ? 1 + 0.15 * ease(t / 1) : 1 + 0.035 * (f / Math.max(1, dur));
  const items = ogelerAt(sahne, t, yeni);
  return (
    <svg viewBox="0 0 960 820" width="100%" height="100%" style={{ transform: `scale(${zoom})`, overflow: 'visible' }}>
      {/* Gökyüzü süsleri yakınlaşmaz: yakın planda kenardan kesilmesin */}
      {items.map(({ o, ts }, i) => (gok(o) ? <Oge key={i} o={o} c={{ t, still: !!still, ts }} /> : null))}
      <g transform={`translate(480 410) scale(${k.zoom}) translate(${-k.x} ${-k.y})`}>
        {items.map(({ o, ts }, i) => (gok(o) ? null : <Oge key={i} o={o} c={{ t, still: !!still, ts }} />))}
      </g>
    </svg>
  );
};

/* ------------------------------ Ders ikonu ------------------------------ */

/**
 * Kilitli birikim: kavanozun içine altın düşer, asma kilit "tık" diye kapanır.
 * "Önceden bağlanma" dersinin görseli (terazi yerine konuyla ilgili).
 */
export const KilitIkon: React.FC<{ f: number; fps: number }> = ({ f, fps }) => {
  const t = f / fps;
  const draw = interpolate(t, [0, 0.4], [0.5, 1], clamp);
  const coin = (k: number) => ease((t - (0.2 + k * 0.5)) / 0.35); // her altın sırayla düşer
  const kapan = ease((t - 1.6) / 0.25); // kilit yaklaşık 1,6. sn'de kapanır
  const sh = 22 * (1 - kapan);
  const bump = t > 1.85 && t < 2.1 ? Math.sin((t - 1.85) * 60) * 3 : 0;
  return (
    <svg viewBox="120 30 360 320" width="100%" height="100%">
      {/* Kavanoz */}
      <Ink d="M200 78 L400 78 L400 104 C 446 136 446 304 400 334 L200 334 C 154 304 154 136 200 104 Z" draw={draw} w={6} fill={C.sail} opacity={0.6} />
      <Ink d="M188 54 L412 54 L412 80 L188 80 Z" draw={draw} w={6} fill={C.wood} />
      {/* Altınlar: üst üste dizilir */}
      {[0, 1, 2, 3].map((k) => {
        const e = coin(k);
        const y = 308 - k * 22 - (1 - e) * 150;
        return (
          <g key={k} opacity={e > 0 ? 1 : 0}>
            <ellipse cx={300 + (k % 2) * 14 - 7} cy={y} rx={52} ry={13} fill={T.sun} stroke={T.ink} strokeWidth={4} />
            <path d={`M${300 + (k % 2) * 14 - 28} ${y} q 28 8 56 0`} stroke={T.ink} strokeWidth={3} fill="none" opacity={0.6} />
          </g>
        );
      })}
      {/* Asma kilit */}
      <g transform={`translate(300 ${236 + bump})`}>
        <Ink d={`M-26 -34 L-26 ${-62 - sh} A26 26 0 0 1 26 ${-62 - sh} L26 -34`} draw={draw} w={11} />
        <Ink d="M-44 -34 L44 -34 L44 40 L-44 40 Z" draw={draw} w={6} fill={T.accent} />
        <circle cx={0} cy={0} r={9} fill={T.paper} stroke={T.ink} strokeWidth={4} />
        <path d="M0 6 L0 24" stroke={T.ink} strokeWidth={6} strokeLinecap="round" />
      </g>
    </svg>
  );
};
