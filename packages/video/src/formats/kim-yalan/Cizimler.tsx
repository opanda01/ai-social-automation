import React from 'react';

/** Kim Yalan Söylüyor çizimleri (kendi SVG'miz): her ismin sabit yüzü ve olay nesnesi. */
const CIZGI = '#0E0E0E';

type Sac = 'kisa' | 'uzun' | 'topuz' | 'kivircik' | 'yan' | 'kut';
interface Tip {
  ten: string;
  sac: Sac;
  sacRengi: string;
  ust: string;
  gozluk?: boolean;
  sakal?: boolean;
}

const TIPLER: Record<string, Tip> = {
  Ali: { ten: '#F2C29A', sac: 'kisa', sacRengi: '#3A2418', ust: '#4F8CFF' },
  Ayşe: { ten: '#F6CDAA', sac: 'uzun', sacRengi: '#6B3A1F', ust: '#FF7AA2' },
  Can: { ten: '#D99B6C', sac: 'kivircik', sacRengi: '#1F1A17', ust: '#FF9F43' },
  Deniz: { ten: '#F2C29A', sac: 'kut', sacRengi: '#D9A441', ust: '#9B7BFF' },
  Zeynep: { ten: '#E8B48A', sac: 'topuz', sacRengi: '#231815', ust: '#2EC4B6', gozluk: true },
  Emre: { ten: '#F6CDAA', sac: 'yan', sacRengi: '#A5532A', ust: '#7BC950', gozluk: true },
  Selin: { ten: '#F6CDAA', sac: 'uzun', sacRengi: '#1F1A17', ust: '#FF6B4A', gozluk: true },
  Burak: { ten: '#C98B5E', sac: 'kisa', sacRengi: '#1F1A17', ust: '#B8C0CC', sakal: true },
};

// English sample names share the same faces
Object.assign(TIPLER, { Alex: TIPLER.Ali, Emma: TIPLER.Ayşe, Sam: TIPLER.Can, Max: TIPLER.Deniz, Zoe: TIPLER.Zeynep, Leo: TIPLER.Emre, Mia: TIPLER.Selin, Ben: TIPLER.Burak });

export type Hal = 'bekliyor' | 'konusuyor' | 'dusunuyor' | 'yalanci' | 'rahat';

export const Supheli: React.FC<{ ad: string; hal: Hal; kare: number; sira: number; boy: number }> = ({ ad, hal, kare, sira, boy }) => {
  const k = TIPLER[ad] ?? TIPLER.Ali!;
  const t = kare / 30;
  const kirp = (kare + sira * 37) % 96 < 4;
  const bak = hal === 'dusunuyor' ? Math.round(Math.sin(t * 1.9 + sira * 2.1)) * 4 : 0;
  const agiz = 4 + 7 * Math.abs(Math.sin(t * 11));
  const egim = hal === 'konusuyor' ? Math.sin(t * 6) * 3 : 0;
  const cizgi = { stroke: CIZGI, strokeWidth: 4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <svg width={boy} height={boy} viewBox="0 0 160 160">
      <clipPath id={`daire-${sira}`}>
        <circle cx={80} cy={80} r={76} />
      </clipPath>
      <circle cx={80} cy={80} r={76} fill="#262626" />
      <g clipPath={`url(#daire-${sira})`}>
        <path d="M22 170 C 24 112 54 108 80 108 C 106 108 136 112 138 170 Z" fill={k.ust} {...cizgi} />
        <g transform={`rotate(${egim} 80 100)`}>
          {k.sac === 'uzun' && <path d="M36 70 C 32 20 128 20 124 70 L 130 122 L 30 122 Z" fill={k.sacRengi} {...cizgi} />}
          {k.sac === 'kut' && <path d="M34 66 C 34 18 126 18 126 66 L 128 100 L 32 100 Z" fill={k.sacRengi} {...cizgi} />}
          {k.sac === 'topuz' && <circle cx={80} cy={24} r={18} fill={k.sacRengi} {...cizgi} />}
          <ellipse cx={80} cy={72} rx={38} ry={42} fill={k.ten} {...cizgi} />
          {k.sakal && <path d="M46 82 C 50 126 110 126 114 82 C 100 98 60 98 46 82 Z" fill={k.sacRengi} opacity={0.85} />}
          {k.sac === 'kivircik' ? (
            [44, 60, 80, 100, 116].map((x, i) => <circle key={x} cx={x} cy={[50, 36, 30, 36, 50][i]} r={15} fill={k.sacRengi} />)
          ) : (
            <path
              d={k.sac === 'yan' ? 'M42 66 C 34 24 110 14 120 62 C 96 56 78 46 70 36 C 66 52 54 62 42 66 Z' : 'M42 64 C 40 20 120 20 118 64 C 104 44 56 44 42 64 Z'}
              fill={k.sacRengi}
              {...cizgi}
            />
          )}
          {/* Kaşlar */}
          <path d={hal === 'yalanci' ? 'M56 56 L72 62 M104 56 L88 62' : hal === 'dusunuyor' ? 'M56 60 L72 56 M88 60 L104 60' : 'M56 59 L72 59 M88 59 L104 59'} fill="none" {...cizgi} />
          {/* Gözler */}
          {kirp || hal === 'rahat' ? (
            <path d="M58 72 q 6 -6 12 0 M90 72 q 6 -6 12 0" fill="none" {...cizgi} />
          ) : (
            <>
              <circle cx={64 + bak} cy={72} r={5} fill={CIZGI} />
              <circle cx={96 + bak} cy={72} r={5} fill={CIZGI} />
            </>
          )}
          {k.gozluk && <path d="M50 72 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0 M82 72 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0 M78 70 L82 70" fill="none" {...cizgi} />}
          {/* Ağız */}
          {hal === 'konusuyor' ? (
            <ellipse cx={80} cy={95} rx={9} ry={agiz} fill={CIZGI} />
          ) : (
            <path
              d={hal === 'yalanci' ? 'M66 98 l7 -5 l7 5 l7 -5 l7 5' : hal === 'rahat' ? 'M66 91 Q 80 106 94 91' : hal === 'dusunuyor' ? 'M72 96 L90 93' : 'M70 94 Q 80 100 90 94'}
              fill="none"
              {...cizgi}
            />
          )}
          {hal === 'yalanci' && <path d="M122 46 q 12 18 0 24 q -12 -6 0 -24 Z" fill="#8FD3FF" {...cizgi} transform={`translate(0 ${(t * 30) % 14})`} />}
        </g>
      </g>
    </svg>
  );
};

/** Olay nesnesi: sorudaki anahtar kelimeye göre. */
export const Nesne: React.FC<{ soru: string; boy: number }> = ({ soru, boy }) => {
  const c = { stroke: '#FFFFFF', strokeWidth: 6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  let govde: React.ReactNode;
  if (/Vazo|vase/.test(soru)) {
    govde = (
      <>
        <path d="M58 20 L102 20 L94 46 C 130 70 124 124 102 142 L58 142 C 36 124 30 70 66 46 Z" fill="#4F8CFF" {...c} />
        <path d="M80 46 L68 76 L90 92 L74 120 L82 142" fill="none" stroke="#0E0E0E" strokeWidth={7} />
      </>
    );
  } else if (/Pasta|cake/.test(soru)) {
    govde = (
      <>
        <path d="M24 82 L136 82 L136 138 L24 138 Z" fill="#FF7AA2" {...c} />
        <path d="M24 82 q 14 28 28 0 q 14 28 28 0 q 14 28 28 0 q 14 28 28 0" fill="#FFF4E8" {...c} />
        <path d="M80 80 L80 46" fill="none" {...c} />
        <path d="M80 18 q 16 18 0 28 q -16 -10 0 -28 Z" fill="#FFD23F" />
      </>
    );
  } else if (/Anahtar|key/.test(soru)) {
    govde = (
      <>
        <circle cx={48} cy={80} r={30} fill="#FFD23F" {...c} />
        <circle cx={44} cy={80} r={9} fill="#0E0E0E" />
        <path d="M78 72 L144 72 L144 106 L128 106 L128 90 L114 90 L114 102 L100 102 L100 90 L78 90 Z" fill="#FFD23F" {...c} />
      </>
    );
  } else if (/Kurabiye|cookies/.test(soru)) {
    govde = (
      <>
        <path d="M80 20 C 112 20 140 46 140 80 C 112 84 112 56 100 52 C 84 50 88 30 80 20 C 46 20 20 46 20 80 C 20 114 46 140 80 140 C 114 140 140 114 140 80" fill="#C98B4E" {...c} />
        {[[56, 56], [50, 96], [84, 82], [104, 108], [76, 118]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={8} fill="#4A2A16" />
        ))}
      </>
    );
  } else {
    govde = (
      <>
        <path d="M80 96 C 80 62 66 44 36 40 C 36 70 52 82 80 80 M80 80 C 82 52 100 40 126 46 C 122 72 104 84 80 80" fill="#A58B3D" {...c} />
        <path d="M46 96 L114 96 L102 144 L58 144 Z" fill="#C96A3D" {...c} />
      </>
    );
  }
  return (
    <svg width={boy} height={boy} viewBox="0 0 160 160" style={{ overflow: 'visible' }}>
      {govde}
    </svg>
  );
};

/** Kapanışta yazının altında yan yana sevinen yüzler. */
export const Yuzler: React.FC<{ adlar: string[]; kare: number }> = ({ adlar, kare }) => (
  <div style={{ position: 'absolute', top: 1180, left: 60, width: 880, display: 'flex', justifyContent: 'center', gap: 20 }}>
    {adlar.map((ad, i) => (
      <div key={ad} style={{ transform: `translateY(${Math.sin(kare / 5 + i * 1.7) * 12}px)` }}>
        <Supheli ad={ad} hal="rahat" kare={kare} sira={10 + i} boy={adlar.length > 3 ? 200 : 240} />
      </div>
    ))}
  </div>
);
