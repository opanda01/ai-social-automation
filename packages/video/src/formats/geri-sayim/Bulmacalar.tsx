/** Çizimli tur türleri: meyve denklemi ve kibrit sorusu. Tamamı SVG; emoji ve resim dosyası yok. */
import React from 'react';
import { interpolate, spring } from 'remotion';
import { SAFE, W } from '../../layout';
import { useStrings } from '../../strings';
import { theme } from '../../themes/mantik-bulmacalari';
import type { Round, timeline } from './props';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
type RT = ReturnType<typeof timeline>['rounds'][number];
type Ortak = { frame: number; rt: RT; fps: number };
const GENISLIK = W - SAFE.left - SAFE.right;

/* ------------------------------- Meyveler -------------------------------- */

type Ad = Extract<Round, { kind: 'meyve' }>['soru']['meyveler'][number];

const Meyve: React.FC<{ ad: Ad; boy: number }> = ({ ad, boy }) => (
  <svg width={boy} height={boy} viewBox="0 0 100 100">
    {ad === 'elma' && (
      <>
        <path d="M50 30C38 18 12 24 12 52c0 24 17 42 28 40 5-1 6-3 10-3s5 2 10 3c11 2 28-16 28-40 0-28-26-34-38-22z" fill="#E5383B" />
        <path d="M50 30c-1-9 1-16 7-22" stroke="#6B3F1D" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M55 17c8-10 20-10 26-6-5 10-16 13-26 6z" fill="#4CAF50" />
        <ellipse cx="28" cy="45" rx="6" ry="11" fill="#fff" opacity="0.4" transform="rotate(25 28 45)" />
      </>
    )}
    {ad === 'muz' && (
      <>
        <path d="M76 14c4 30-14 60-62 62-4 1-6 6-2 9 34 20 82-6 76-66-1-5-3-8-7-9z" fill="#FFD23F" stroke="#C99A0B" strokeWidth="3" strokeLinejoin="round" />
        <path d="M76 14l-2-9 9-1 1 11z" fill="#6B4A12" />
        <path d="M20 80c34 6 58-14 62-48" stroke="#C99A0B" strokeWidth="3" fill="none" />
      </>
    )}
    {ad === 'portakal' && (
      <>
        <circle cx="50" cy="56" r="38" fill="#FF9F1C" />
        <path d="M50 20c8-12 20-13 28-8-6 11-17 15-28 8z" fill="#4CAF50" />
        <circle cx="50" cy="22" r="5" fill="#7A4A12" />
        <ellipse cx="34" cy="44" rx="7" ry="11" fill="#fff" opacity="0.35" transform="rotate(35 34 44)" />
      </>
    )}
    {ad === 'uzum' && (
      <>
        <path d="M50 24V8" stroke="#6B3F1D" strokeWidth="6" strokeLinecap="round" />
        <path d="M52 14c8-9 20-8 26-3-7 9-17 11-26 3z" fill="#4CAF50" />
        {[[30, 34], [52, 32], [72, 36], [41, 52], [62, 53], [31, 68], [52, 71], [43, 87]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="12.5" fill="#9B5DE5" stroke="#6D35B5" strokeWidth="2.5" />
        ))}
      </>
    )}
    {ad === 'cilek' && (
      <>
        <path d="M50 94C28 82 12 58 14 40c2-16 22-18 36-10 14-8 34-6 36 10 2 18-14 42-36 54z" fill="#FF4D6D" />
        <path d="M50 32L30 18l15 2 5-13 5 13 15-2z" fill="#3E9B4F" />
        {[[34, 46], [52, 44], [68, 48], [42, 60], [60, 62], [50, 76]].map(([x, y]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="2.4" ry="3.6" fill="#FFE08A" />
        ))}
      </>
    )}
  </svg>
);

export const MeyveTur: React.FC<Ortak & { r: Extract<Round, { kind: 'meyve' }> }> = ({ r, frame, rt, fps }) => {
  const acik = frame >= rt.reveal.from;
  const pop = spring({ frame: frame - rt.reveal.from, fps, config: { damping: 12 } });
  const satir = (meyveler: Ad[], islemler: string[], sonuc: React.ReactNode, top: number, soru: boolean) => (
    <div
      key={top}
      style={{ position: 'absolute', top, left: SAFE.left, width: GENISLIK, height: 148, borderRadius: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, background: soru ? '#FFF6E5' : 'rgba(255,255,255,0.12)', color: soru ? theme.bg : theme.text, fontSize: 70, fontWeight: 700 }}
    >
      {meyveler.map((m, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span>{islemler[i - 1]}</span>}
          <Meyve ad={m} boy={120} />
        </React.Fragment>
      ))}
      <span>=</span>
      <span style={{ width: 120, textAlign: 'center' }}>{sonuc}</span>
    </div>
  );
  return (
    <>
      {r.satirlar.map((s, i) => satir(s.meyveler, ['+', '+'], s.toplam, 600 + i * 158, false))}
      {satir(
        r.soru.meyveler,
        r.soru.islemler,
        <span style={{ display: 'inline-block', color: acik ? '#14864F' : '#D97706', scale: acik ? 0.6 + 0.4 * pop : 1 + 0.08 * Math.sin(frame / 4) }}>{acik ? r.answer : '?'}</span>,
        1074,
        true,
      )}
      {frame >= rt.solution.from && (
        <div style={{ position: 'absolute', top: 1260, left: SAFE.left, width: GENISLIK, display: 'flex', justifyContent: 'center', gap: 24, opacity: interpolate(frame, [rt.solution.from, rt.solution.from + 6], [0, 1], clamp) }}>
          {Object.entries(r.degerler).map(([m, d]) => (
            <div key={m} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 24px', borderRadius: 999, background: theme.correct, color: theme.bg, fontSize: 50, fontWeight: 700 }}>
              <Meyve ad={m as Ad} boy={64} />= {d}
            </div>
          ))}
        </div>
      )}
    </>
  );
};

/* -------------------------------- Kibrit --------------------------------- */

/** Çöpün merkezi ve açısı (derece; 0 = yatay). */
type Cop = { id: string; x: number; y: number; a: number };
const RAKAM: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };
const PARCA: Record<string, [number, number, number]> = { a: [80, 0, 0], b: [160, 80, 90], c: [160, 240, 90], d: [80, 320, 0], e: [0, 240, 90], f: [0, 80, 90], g: [80, 160, 0] };
const BOY = 140;
/** Sembollerin sol kenarı: rakam 160, işaret 130 genişlik. */
const YER = [0, 214, 398, 612, 796];

function copler(denklem: string): Cop[] {
  const out: Cop[] = [];
  [...denklem].forEach((c, i) => {
    const x = YER[i]!;
    if (RAKAM[c]) {
      for (const p of RAKAM[c]) {
        const [px, py, a] = PARCA[p]!;
        out.push({ id: `${i}${p}`, x: x + px, y: py, a });
      }
    } else if (c === '=') {
      out.push({ id: `${i}u`, x: x + 65, y: 125, a: 0 }, { id: `${i}l`, x: x + 65, y: 195, a: 0 });
    } else {
      out.push({ id: `${i}h`, x: x + 65, y: 160, a: 0 });
      if (c === '+') out.push({ id: `${i}v`, x: x + 65, y: 160, a: 90 });
    }
  });
  return out;
}

const Cubuk: React.FC<{ c: Cop; vurgu?: string }> = ({ c, vurgu }) => (
  <g transform={`translate(${c.x} ${c.y}) rotate(${c.a})`}>
    {vurgu && <rect x={-BOY / 2 - 8} y={-20} width={BOY + 16} height={40} rx={20} fill={vurgu} opacity={0.55} />}
    <rect x={-BOY / 2} y={-11} width={BOY} height={22} rx={8} fill="#E8B872" />
    <rect x={-BOY / 2} y={3} width={BOY} height={8} rx={4} fill="#C4924E" />
    <ellipse cx={BOY / 2 - 8} cy={0} rx={20} ry={15} fill="#E5383B" />
  </g>
);

export const KibritTur: React.FC<Ortak & { r: Extract<Round, { kind: 'kibrit' }> }> = ({ r, frame, rt }) => {
  const strings = useStrings();
  const once = copler(r.once);
  const sonra = copler(r.sonra);
  const giden = once.find((c) => !sonra.some((s) => s.id === c.id))!;
  const gelen = sonra.find((s) => !once.some((c) => c.id === s.id))!;
  const t = interpolate(frame, [rt.reveal.from, rt.reveal.from + 24], [0, 1], clamp);
  const yumusak = t * t * (3 - 2 * t);
  const ara = (a: number, b: number) => a + (b - a) * yumusak;
  const oynayan: Cop = { id: 'oynayan', x: ara(giden.x, gelen.x), y: ara(giden.y, gelen.y) - Math.sin(Math.PI * t) * 190, a: ara(giden.a, gelen.a) };
  const ipucu = frame < rt.reveal.from;
  return (
    <>
      <div style={{ position: 'absolute', top: 640, left: SAFE.left, width: GENISLIK, height: 620, borderRadius: 40, background: '#17112B', border: '4px solid rgba(255,255,255,0.14)' }} />
      <svg style={{ position: 'absolute', top: 700, left: SAFE.left + 20, overflow: 'visible' }} width={GENISLIK - 40} height={470} viewBox="-70 -90 1096 500">
        {once.filter((c) => c.id !== giden.id).map((c) => <Cubuk key={c.id} c={c} />)}
        <Cubuk c={oynayan} vurgu={ipucu ? undefined : theme.correct} />
      </svg>
      <div style={{ position: 'absolute', top: 1180, left: SAFE.left, width: GENISLIK, textAlign: 'center', fontSize: 46, fontWeight: 700, color: ipucu ? theme.accent : theme.correct }}>
        {ipucu ? strings.moveOne : r.answer}
      </div>
    </>
  );
};
