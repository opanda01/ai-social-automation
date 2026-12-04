import React from 'react';
import { interpolate, spring } from 'remotion';
import { storyTheme as T } from '../../themes/psikoloji';
import type { Art } from './props';

/**
 * Sade çizgi çizimler (kendi çizimimiz; başka hesabın karakterleri örnek alınmaz).
 * viewBox 960×820, ekranda x=60, y=400'e yerleşir. Zemin çizgisi y≈705.
 * `draw` 0→1: çizgiler kalemle çiziliyormuş gibi belirir (pathLength=1 hilesi).
 */
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

type InkProps = { d: string; draw?: number; w?: number; fill?: string; color?: string; opacity?: number };
export const Ink: React.FC<InkProps> = ({ d, draw = 1, w = 6, fill = 'none', color = T.ink, opacity = 1 }) => (
  <path
    d={d}
    pathLength={1}
    strokeDasharray="1 1"
    strokeDashoffset={1 - draw}
    stroke={color}
    strokeWidth={w}
    strokeLinecap="round"
    strokeLinejoin="round"
    // Dolgu çizgi bitmeye yakın belirir
    fill={fill}
    fillOpacity={fill === 'none' ? 0 : interpolate(draw, [0.6, 1], [0, opacity], clamp)}
  />
);

/* ------------------------------- Parçalar -------------------------------- */

const Ground: React.FC<{ draw: number }> = ({ draw }) => (
  <>
    <Ink d="M30 708 C 250 700, 520 712, 930 704" draw={draw} w={5} />
    <Ink d="M120 735 L 180 733 M 430 740 L 520 738 M 760 734 L 830 736" draw={draw} w={3} color={T.inkSoft} />
  </>
);

const Sun: React.FC<{ draw: number; spin: number; glow?: number }> = ({ draw, spin, glow = 0 }) => (
  <g transform={`translate(150 135)`}>
    <circle r={58 + glow * 10} fill={T.sun} opacity={0.18 + glow * 0.25 * draw} />
    <Ink d="M0 -52 A52 52 0 1 1 -0.1 -52" draw={draw} w={6} fill={T.sun} opacity={0.35} color={T.ink} />
    <g transform={`rotate(${spin})`}>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const r1 = 68;
        const r2 = 92 + (i % 2) * 14 + glow * 10;
        return <Ink key={i} d={`M${r1 * Math.cos(a)} ${r1 * Math.sin(a)} L${r2 * Math.cos(a)} ${r2 * Math.sin(a)}`} draw={draw} w={5} />;
      })}
    </g>
  </g>
);

const Barrel: React.FC<{ draw: number }> = ({ draw }) => (
  <>
    <Ink d="M650 475 C 760 455, 880 480, 900 540 C 915 590, 905 650, 890 680 C 860 715, 760 720, 650 705" draw={draw} fill={T.paperDark} opacity={0.8} />
    <Ink d="M650 475 C 580 480, 590 700, 650 705 C 712 700, 712 480, 650 475 Z" draw={draw} fill={T.inkSoft} opacity={0.35} />
    <Ink d="M735 466 C 760 540, 760 640, 735 714" draw={draw} w={5} />
    <Ink d="M830 474 C 852 540, 852 640, 830 708" draw={draw} w={5} />
  </>
);

type Mood = 'huzur' | 'rahatsiz' | 'gulumseme';
const Diogenes: React.FC<{ draw: number; mood: Mood }> = ({ draw, mood }) => {
  const eyesOpen = mood === 'rahatsiz';
  return (
    <g>
      {/* Gövde / pelerin: fıçıya yaslanmış oturuyor */}
      <Ink d="M590 560 C 560 600, 540 650, 545 692 L 650 702 C 655 650, 645 600, 630 565 Z" draw={draw} fill="#E2D3AF" />
      {/* Bacaklar sola uzanıyor */}
      <Ink d="M550 688 C 520 690, 480 694, 430 700 L 418 690" draw={draw} />
      <Ink d="M556 700 C 520 704, 490 708, 446 712 L 436 704" draw={draw} />
      {/* Kol: dizine dayanmış */}
      <Ink d="M600 590 C 578 620, 575 650, 598 668" draw={draw} />
      {/* Baş */}
      <Ink d="M610 486 A34 34 0 1 1 609.9 486" draw={draw} fill={T.paper} />
      {/* Saç: kel tepe, yanlarda tutam */}
      <Ink d="M578 512 C 572 500, 576 490, 584 488 M642 512 C 648 500, 644 490, 636 488" draw={draw} w={4} />
      {/* Sakal */}
      <Ink d="M584 530 Q586 578 610 588 Q634 578 636 530" draw={draw} fill="#D9C9A3" />
      {/* Gözler */}
      {eyesOpen ? (
        <>
          <circle cx={598} cy={518} r={4.5} fill={T.ink} opacity={draw} />
          <circle cx={622} cy={518} r={4.5} fill={T.ink} opacity={draw} />
          <Ink d="M590 506 L606 510 M630 506 L614 510" draw={draw} w={4} />
        </>
      ) : (
        <Ink d="M591 519 Q598 525 605 519 M615 519 Q622 525 629 519" draw={draw} w={4} />
      )}
      {/* Ağız */}
      <Ink d={mood === 'rahatsiz' ? 'M601 543 Q610 537 619 543' : 'M600 539 Q610 547 620 539'} draw={draw} w={4} />
    </g>
  );
};

const Alexander: React.FC<{ draw: number; offer?: number; walk?: number }> = ({ draw, offer = 0, walk = 0 }) => {
  // offer 0→1: sağ kol aşağıdan öne uzanır; walk: adım salınımı (radyan)
  const hand = { x: interpolate(offer, [0, 1], [375, 470]), y: interpolate(offer, [0, 1], [480, 398]) };
  const elbow = { x: interpolate(offer, [0, 1], [368, 420]), y: interpolate(offer, [0, 1], [425, 395]) };
  const step = Math.sin(walk) * 14;
  return (
    <g>
      {/* Pelerin (vurgu rengi) */}
      <Ink d="M292 352 C 255 450, 250 560, 268 640 L 304 628 L 300 360 Z" draw={draw} fill={T.accent} opacity={0.9} color={T.ink} />
      {/* Mızrak */}
      <Ink d="M252 205 L 262 706" draw={draw} w={5} />
      <Ink d="M246 208 L 251 172 L 258 207 Z" draw={draw} w={4} fill={T.ink} />
      {/* Bacaklar */}
      <Ink d={`M302 540 L ${298 + step} 700 L ${280 + step} 706`} draw={draw} />
      <Ink d={`M340 540 L ${346 - step} 700 L ${364 - step} 706`} draw={draw} />
      {/* Zırh + etek */}
      <Ink d="M290 352 L350 352 L360 480 L280 480 Z" draw={draw} fill="#E2D3AF" />
      <Ink d="M300 392 Q320 404 340 392 M296 430 Q320 442 344 430" draw={draw} w={4} />
      <Ink d="M280 480 L360 480 L368 542 L272 542 Z" draw={draw} fill={T.paperDark} />
      <Ink d="M292 482 L290 540 M308 482 L307 540 M324 482 L324 540 M340 482 L341 540 M354 482 L357 540" draw={draw} w={3} />
      {/* Kollar */}
      <Ink d="M290 366 C 272 410, 262 450, 258 478" draw={draw} />
      <Ink d={`M350 366 Q ${elbow.x} ${elbow.y} ${hand.x} ${hand.y}`} draw={draw} />
      {/* Boyun + baş */}
      <Ink d="M320 336 L320 352" draw={draw} />
      <Ink d="M320 264 A36 36 0 1 1 319.9 264" draw={draw} fill={T.paper} />
      <circle cx={308} cy={302} r={4.5} fill={T.ink} opacity={draw} />
      <circle cx={332} cy={302} r={4.5} fill={T.ink} opacity={draw} />
      <Ink d="M308 318 Q320 326 332 318" draw={draw} w={4} />
      {/* Miğfer + sorguç */}
      <Ink d="M282 296 C 282 248, 358 248, 358 296" draw={draw} />
      <Ink d="M290 262 C 300 212, 348 202, 370 242 C 352 236, 322 240, 302 268 Z" draw={draw} w={4} fill={T.accent} />
    </g>
  );
};

const Temple: React.FC<{ draw: number }> = ({ draw }) => (
  <g opacity={0.55}>
    <Ink d="M500 300 L 680 228 L 860 300 Z" draw={draw} w={4} />
    <Ink d="M500 300 L 860 300 M510 318 L 850 318" draw={draw} w={4} />
    {[540, 610, 680, 750, 820].map((x) => (
      <Ink key={x} d={`M${x - 14} 322 L ${x - 14} 690 M${x + 14} 322 L ${x + 14} 690 M${x - 22} 690 L ${x + 22} 690`} draw={draw} w={4} />
    ))}
  </g>
);

/** Genel çizim: açık parşömen + tüy kalem + defne dalları. Hikâyeye özel çizim yokken kullanılır. */
const Scroll: React.FC<{ draw: number; f: number; fps: number }> = ({ draw, f, fps }) => {
  const sway = Math.sin((f / fps) * 1.6) * 3;
  return (
    <g>
      {/* Defne dalları */}
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(480 430) scale(${side} 1)`}>
          <Ink d="M-40 250 C -230 220, -330 60, -300 -150" draw={draw} w={5} />
          {Array.from({ length: 7 }, (_, i) => {
            const t = i / 6;
            const x = -40 - 270 * t + 20 * t * t;
            const y = 250 - 380 * t;
            return <Ink key={i} d={`M${x} ${y} q -48 -8 -58 -38 q 40 -2 58 38 Z`} draw={draw} w={4} fill={T.paperDark} />;
          })}
        </g>
      ))}
      {/* Parşömen */}
      <Ink d="M300 250 L 660 250 L 660 610 L 300 610 Z" draw={draw} fill="#F7EED8" />
      <Ink d="M282 236 C 282 210, 318 210, 318 236 L 318 262 L 282 262 Z M642 236 C 642 210, 678 210, 678 236 L 678 262 L 642 262 Z" draw={draw} w={5} fill={T.paperDark} />
      <Ink d="M282 598 C 282 572, 318 572, 318 598 L 318 624 L 282 624 Z M642 598 C 642 572, 678 572, 678 598 L 678 624 L 642 624 Z" draw={draw} w={5} fill={T.paperDark} />
      {[310, 360, 410, 460, 510].map((y, i) => (
        <Ink key={y} d={`M340 ${y} q 30 -10 60 0 t 60 0 t 60 0 t 60 0${i % 2 ? '' : ' t 40 0'}`} draw={interpolate(draw, [0.3 + i * 0.1, 0.5 + i * 0.1], [0, 1], clamp)} w={4} color={T.inkSoft} />
      ))}
      {/* Tüy kalem (vurgu rengi) */}
      <g transform={`rotate(${-28 + sway} 640 560)`}>
        <Ink d="M640 560 C 650 470, 690 380, 740 330 C 720 420, 690 500, 640 560 Z" draw={draw} w={4} fill={T.accent} />
        <Ink d="M640 560 L 700 420" draw={draw} w={3} />
      </g>
    </g>
  );
};

/* -------------------------------- Sahneler ------------------------------- */

/** f: sahne içi kare, dur: sahne süresi (kare). still: kapak karesi gibi tam çizili hâl. */
export const StoryArt: React.FC<{ art: Art; f: number; dur: number; fps: number; still?: boolean }> = ({ art, f, dur, fps, still }) => {
  // Sahne boş başlamaz: yarı çizili açılır, 0,4 sn'de tamamlanır (parametreler çağrı yerlerinde sıra niyetini gösterir)
  const draw = (_start: number, _len = 0.9) => (still ? 1 : interpolate(f, [0, 0.4 * fps], [0.5, 1], clamp));
  const spin = (f / fps) * 6;
  const zoom = 1 + 0.035 * (f / Math.max(1, dur)); // yavaş yakınlaşma: her an küçük hareket

  let body: React.ReactNode;
  switch (art) {
    case 'yazi':
      body = <Scroll draw={draw(0, 1.4)} f={f} fps={fps} />;
      break;
    case 'kapak':
      body = (
        <>
          <Sun draw={1} spin={spin} />
          <Ground draw={1} />
          <Barrel draw={1} />
          <Diogenes draw={1} mood="huzur" />
          <Alexander draw={1} />
        </>
      );
      break;
    case 'korint': {
      const enter = still ? 1 : spring({ frame: f - 4, fps, config: { damping: 200 }, durationInFrames: Math.round(fps * 2.2) });
      return (
        <svg viewBox="0 0 960 820" width="100%" height="100%" style={{ transform: `scale(${zoom})` }}>
          <Temple draw={draw(0, 1.6)} />
          <Ground draw={draw(0, 0.8)} />
          <g transform={`translate(${interpolate(enter, [0, 1], [-420, 0])} 0)`}>
            <Alexander draw={1} walk={enter < 0.98 ? (f / fps) * 9 : 0} />
          </g>
        </svg>
      );
    }
    case 'fici':
      body = (
        <>
          <Sun draw={draw(0.2)} spin={spin} glow={0.4} />
          <Ground draw={draw(0, 0.6)} />
          <Barrel draw={draw(0.3, 1)} />
          <Diogenes draw={draw(0.9, 1.2)} mood="huzur" />
        </>
      );
      break;
    case 'teklif':
      body = (
        <>
          <Sun draw={1} spin={spin} />
          <Ground draw={1} />
          <Barrel draw={1} />
          <Diogenes draw={1} mood="huzur" />
          <Alexander draw={draw(0, 0.8)} offer={interpolate(f, [fps * 0.9, fps * 1.6], [0, 1], clamp)} />
        </>
      );
      break;
    case 'golge': {
      const shade = interpolate(f, [0, fps * 0.8], [0, 1], clamp);
      body = (
        <>
          <Sun draw={1} spin={spin} />
          <Ground draw={1} />
          <path d="M285 706 L365 706 L700 700 L690 470 L560 470 Z" fill={T.ink} opacity={0.26 * shade} />
          <Barrel draw={1} />
          <Diogenes draw={1} mood={f > fps * 0.7 ? 'rahatsiz' : 'huzur'} />
          <Alexander draw={1} offer={1} />
        </>
      );
      break;
    }
    case 'cekil': {
      const move = still ? 1 : spring({ frame: f - 6, fps, config: { damping: 18, stiffness: 90 } });
      const shade = 1 - move;
      return (
        <svg viewBox="0 0 960 820" width="100%" height="100%" style={{ transform: `scale(${zoom})` }}>
          <Sun draw={1} spin={spin} glow={move} />
          <Ground draw={1} />
          <path d="M285 706 L365 706 L700 700 L690 470 L560 470 Z" fill={T.ink} opacity={0.26 * shade} transform={`translate(${-150 * move} 0)`} />
          <Barrel draw={1} />
          <Diogenes draw={1} mood={move > 0.6 ? 'gulumseme' : 'rahatsiz'} />
          <g transform={`translate(${-150 * move} 0)`}>
            <Alexander draw={1} offer={1 - move} />
          </g>
        </svg>
      );
    }
  }

  return (
    <svg viewBox="0 0 960 820" width="100%" height="100%" style={{ transform: `scale(${still ? 1 : zoom})` }}>
      {body}
    </svg>
  );
};

/** Kavram sahnesi ikonu: terazi — solda taç (mal/statü), sağda güneş (sade hayat). */
export const ScaleIcon: React.FC<{ f: number; fps: number }> = ({ f, fps }) => {
  const draw = interpolate(f, [0, fps * 0.4], [0.5, 1], clamp);
  const tilt = interpolate(f, [fps * 1, fps * 2], [0, -9], clamp);
  return (
    <svg viewBox="0 0 600 360" width="100%" height="100%">
      <Ink d="M300 60 L 300 320 M220 330 L 380 330" draw={draw} />
      <g transform={`rotate(${tilt} 300 70)`}>
        <Ink d="M120 70 L 480 70" draw={draw} />
        <Ink d="M120 70 L 80 180 L 160 180 Z M480 70 L 440 180 L 520 180 Z" draw={draw} w={4} />
        {/* Sol kefe: taç (mal/statü) */}
        <Ink d="M88 175 L 92 140 L 106 156 L 120 132 L 134 156 L 148 140 L 152 175 Z" draw={draw} w={4} fill={T.accent} />
        {/* Sağ kefe: güneş (sade hayat) */}
        <Ink d="M480 166 A14 14 0 1 1 479.9 166" draw={draw} w={4} fill={T.sun} />
      </g>
    </svg>
  );
};
