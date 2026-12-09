import { LangContext, useStrings } from '../../strings';
import React from 'react';
import { z } from 'zod';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Nunito';
import { FPS, SAFE, W } from '../../layout';
import { IFADELER, Karakter, type Kim } from '../../characters/Karakter';
import { sceneMinSec } from '@ro/pipeline/formats/mesajlasma';
import { BackdropSchema } from '@ro/pipeline/script';
import { Backdrop } from '../../components/Backdrop';
import { CHAT_THEMES, ThemeNameSchema, cssColors } from '@ro/pipeline/themes';

const { fontFamily } = loadFont('normal', { weights: ['600', '800'], subsets: ['latin', 'latin-ext'] });
const { colors: C, vars: chatThemeVars } = cssColors('c', CHAT_THEMES);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const AD: Record<Kim, string> = { ece: 'Ece', mert: 'Mert' };

/**
 * Mesajlaşma (ai-cift, couple-chat). Kendi tasarımımız mesaj ekranı: uygulama taklidi yok (niş kuralı).
 * Girdi: üretim hattının senaryosu (sahne zamanları seslendirmeden gelir). Sahne türleri:
 *   chat-msg   { from, text }                 → balon (+ ilk sahnede perspective, hookTitle)
 *   chat-react { who, ifade, thought }        → büyük karakter + düşünce balonu
 */
const Msg = z.object({ from: z.enum(['ece', 'mert']), text: z.string(), perspective: z.enum(['ece', 'mert']).optional(), hookTitle: z.string().optional() });
const React_ = z.object({ who: z.enum(['ece', 'mert']), ifade: z.enum(IFADELER), thought: z.string() });
export const MesajlasmaGirdi = z.object({
  formatId: z.literal('mesajlasma'),
  lang: z.enum(['tr', 'en']).optional(),
  theme: ThemeNameSchema.optional(),
  backdrop: BackdropSchema.optional(),
  scenes: z.array(
    z.object({
      id: z.string(),
      component: z.enum(['chat-msg', 'chat-react']),
      startSec: z.number(),
      durationSec: z.number(),
      props: z.record(z.string(), z.unknown()),
      audio: z.object({ src: z.string(), durationSec: z.number() }).optional(),
    }),
  ),
  voice: z.object({ musicVolume: z.number() }).optional(),
});
export type MesajlasmaGirdi = z.infer<typeof MesajlasmaGirdi>;

/** Son sahneden sonra kısa bekleme (punchline otursun). */
const TAIL_SEC = 0.6;

/**
 * Zaman çizelgesi (sn): sahne = max(seslendirmenin verdiği süre, okuma süresi). Kanca kendi süresiyle (≤ 2,5 sn).
 * Sahnenin sesi sahne başında çalar; okuma süresi uzunsa sahne sessiz bir bekleme ile uzar.
 */
export function chatTimeline(p: MesajlasmaGirdi) {
  let cursor = 0;
  const scenes = p.scenes.map((sc, i) => {
    const text = sc.component === 'chat-msg' ? String(sc.props.text ?? '') : String(sc.props.thought ?? '');
    const dur = i === 0 ? sc.durationSec : Math.max(sc.durationSec, sceneMinSec(sc.component, text));
    const s = { ...sc, startSec: cursor, durationSec: dur };
    cursor += dur;
    return s;
  });
  return { scenes, totalSec: cursor + TAIL_SEC };
}
export const totalFrames = (p: MesajlasmaGirdi) => Math.ceil(chatTimeline(p).totalSec * FPS);

export const Mesajlasma: React.FC<MesajlasmaGirdi> = (input) => {
  const p = { ...input, scenes: chatTimeline(input).scenes };
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const first = Msg.parse(p.scenes[0]!.props);
  const owner: Kim = first.perspective ?? 'ece';
  const contact: Kim = owner === 'ece' ? 'mert' : 'ece';

  const msgs = p.scenes.flatMap((sc) => (sc.component === 'chat-msg' ? [{ sc, m: Msg.parse(sc.props) }] : []));
  const shown = msgs.filter(({ sc }, i) => i === 0 || t >= sc.startSec);
  const reactIdx = p.scenes.findIndex((sc) => sc.component === 'chat-react' && t >= sc.startSec && t < sc.startSec + sc.durationSec);
  const react = reactIdx >= 0 ? p.scenes[reactIdx]! : null;

  // Bir sonraki mesajdan hemen önce "yazıyor…" (önceki sahnenin son 0,45 sn'si)
  const next = msgs.find(({ sc }) => sc.startSec > t);
  const typing = next && next.sc.startSec - t < 0.45 && !react ? next.m.from : null;
  const musicVolume = p.voice?.musicVolume ?? 0.15;
  const total = totalFrames(p);

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
    <AbsoluteFill style={{ ...chatThemeVars(p.theme), background: C.bg, fontFamily, color: C.ink }}>
      <Backdrop backdrop={p.backdrop} bg={C.bg} />
      <Audio src={staticFile('sfx/cift-dongu.wav')} loop volume={(f) => musicVolume * interpolate(f, [0, 8, total - 15, total - 1], [0.6, 1, 1, 0], clamp)} />
      {p.scenes.map((sc, i) => (
        <Sequence key={sc.id} from={Math.round(sc.startSec * fps)} durationInFrames={Math.max(1, Math.round(sc.durationSec * fps))} layout="none">
          {sc.component === 'chat-msg' && i > 0 && <Audio src={staticFile('sfx/mesaj.wav')} volume={0.5} />}
          {sc.component === 'chat-react' && <Audio src={staticFile('sfx/whoosh.wav')} volume={0.35} />}
          {sc.audio && <Audio src={staticFile(sc.audio.src)} />}
        </Sequence>
      ))}

      <Header contact={contact} typing={typing === contact} t={t} />
      {first.hookTitle && t < (p.scenes[1]?.startSec ?? 2.5) && <HookTitle text={first.hookTitle} />}

      <div style={{ opacity: react ? 0.25 : 1 }}>
        <Chat items={shown.map(({ sc, m }) => ({ id: sc.id, from: m.from, text: m.text, at: sc.startSec }))} owner={owner} typing={typing} frame={frame} fps={fps} />
      </div>

      {react && <Reaction r={React_.parse(react.props)} from={react.startSec} frame={frame} fps={fps} />}
    </AbsoluteFill>
    </LangContext.Provider>
  );
};

/* ---------------------------------- Parçalar ---------------------------------- */

const HEADER_TOP = SAFE.top - 20;

const Header: React.FC<{ contact: Kim; typing: boolean; t: number }> = ({ contact, typing }) => {
  const strings = useStrings();
  return (
  <div
    style={{
      position: 'absolute',
      top: HEADER_TOP,
      left: SAFE.left,
      right: SAFE.right,
      height: 130,
      borderRadius: 36,
      background: '#FFFFFF',
      border: `4px solid ${C.ink}`,
      display: 'flex',
      alignItems: 'center',
      gap: 22,
      padding: '0 26px',
    }}
  >
    <div style={{ width: 96, height: 96, borderRadius: 48, overflow: 'hidden', border: `4px solid ${C.ink}`, background: contact === 'ece' ? '#D8F8EE' : '#FDE2E8' }}>
      <Karakter kim={contact} ifade="mutlu" style={{ width: 96, height: 115, marginTop: -4 }} />
    </div>
    <div>
      <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 1 }}>{AD[contact]}</div>
      <div style={{ fontSize: 28, fontWeight: 600, color: typing ? C.pink : C.soft, marginTop: 6 }}>{typing ? strings.typing : strings.online}</div>
    </div>
  </div>
  );
};

const HookTitle: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ position: 'absolute', bottom: SAFE.bottom + 40, left: SAFE.left, right: SAFE.right, textAlign: 'center' }}>
    <span style={{ display: 'inline-block', padding: '20px 36px', borderRadius: 28, background: C.pink, color: '#FFFFFF', fontSize: 60, fontWeight: 800 }}>{text}</span>
  </div>
);

const FONT = 52;
const MAX_W = 720;
const CHAT_TOP = HEADER_TOP + 170;
const CHAT_BOTTOM = 1920 - SAFE.bottom - 20;

/** Balon yüksekliği tahmini (satır başına ~24 karakter, 52 px yazı). Kaydırma için yeterince doğru. */
const bubbleH = (text: string) => Math.ceil(Math.max(1, text.length) / 24) * 68 + 48;

const Chat: React.FC<{ items: { id: string; from: Kim; text: string; at: number }[]; owner: Kim; typing: Kim | null; frame: number; fps: number }> = ({
  items,
  owner,
  typing,
  frame,
  fps,
}) => {
  const GAP = 22;
  const heights = items.map((m) => bubbleH(m.text));
  const content = heights.reduce((a, b) => a + b + GAP, 0) + (typing ? 100 : 0);
  // Taşarsa yukarı kaydır (yumuşak)
  const overflow = Math.max(0, content - (CHAT_BOTTOM - CHAT_TOP));
  let y = CHAT_TOP - overflow;
  return (
    <>
      {items.map((m, i) => {
        const top = y;
        y += heights[i]! + GAP;
        const mine = m.from === owner;
        const s = i === 0 && frame === 0 ? 1 : spring({ frame: frame - Math.round(m.at * fps), fps, config: { damping: 14, stiffness: 180 } });
        return (
          <div
            key={m.id}
            style={{
              position: 'absolute',
              top,
              [mine ? 'right' : 'left']: mine ? SAFE.right : SAFE.left,
              maxWidth: MAX_W,
              padding: '20px 30px',
              borderRadius: 34,
              [mine ? 'borderBottomRightRadius' : 'borderBottomLeftRadius']: 8,
              background: mine ? C.teal : '#FFFFFF',
              border: `4px solid ${C.ink}`,
              fontSize: FONT,
              fontWeight: 600,
              lineHeight: 1.3,
              transform: `scale(${0.8 + 0.2 * s})`,
              transformOrigin: mine ? 'bottom right' : 'bottom left',
              opacity: s,
            }}
          >
            {m.text}
          </div>
        );
      })}
      {typing && (
        <div style={{ position: 'absolute', top: y, [typing === owner ? 'right' : 'left']: typing === owner ? SAFE.right : SAFE.left, padding: '22px 30px', borderRadius: 34, background: '#FFFFFF', border: `4px solid ${C.ink}`, display: 'flex', gap: 12 }}>
          {[0, 1, 2].map((k) => (
            <div key={k} style={{ width: 16, height: 16, borderRadius: 8, background: C.ink, opacity: 0.35 + 0.65 * Math.abs(Math.sin((frame / fps) * 6 - k)) }} />
          ))}
        </div>
      )}
    </>
  );
};

const Reaction: React.FC<{ r: z.infer<typeof React_>; from: number; frame: number; fps: number }> = ({ r, from, frame, fps }) => {
  const local = frame - Math.round(from * fps);
  const s = spring({ frame: local, fps, config: { damping: 13, stiffness: 140 } });
  const blink = local % 70 > 64 ? 1 : 0;
  const bob = Math.sin(local / 9) * 6;
  const size = 820;
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: (W - size) / 2, top: 1920 - SAFE.bottom - size * 1.2 + 120 + (1 - s) * 500 + bob, width: size }}>
        <Karakter kim={r.who} ifade={r.ifade} blink={blink} tilt={Math.sin(local / 14) * 2} style={{ width: size, height: size * 1.2 }} />
      </div>
      <div
        style={{
          position: 'absolute',
          top: CHAT_TOP + 20,
          left: SAFE.left + 30,
          right: SAFE.right + 30,
          padding: '30px 40px',
          borderRadius: 50,
          background: '#FFFFFF',
          border: `5px solid ${C.ink}`,
          fontSize: 58,
          fontWeight: 800,
          lineHeight: 1.2,
          textAlign: 'center',
          transform: `scale(${0.6 + 0.4 * s})`,
          opacity: s,
        }}
      >
        <div style={{ fontSize: 32, fontWeight: 800, color: r.who === 'ece' ? C.teal : C.pink, marginBottom: 6 }}>{AD[r.who].toUpperCase()}</div>
        {r.thought}
      </div>
    </AbsoluteFill>
  );
};

export const MESAJLASMA_ORNEK: MesajlasmaGirdi = {
  formatId: 'mesajlasma',
  scenes: [
    { id: 'kanca', component: 'chat-msg', startSec: 0, durationSec: 2.2, props: { from: 'ece', text: 'Tamam.', perspective: 'mert', hookTitle: 'Tek kelimelik mesaj' } },
    { id: 'm2', component: 'chat-msg', startSec: 2.2, durationSec: 3, props: { from: 'mert', text: 'Tamam mı, tamam. mı?' } },
    { id: 'tepki1', component: 'chat-react', startSec: 5.2, durationSec: 3, props: { who: 'mert', ifade: 'saskin', thought: 'Nokta koydu. Bu iş ciddi.' } },
    { id: 'm3', component: 'chat-msg', startSec: 8.2, durationSec: 3.4, props: { from: 'ece', text: 'Sadece tamam dedim Mert.' } },
    { id: 'tepki2', component: 'chat-react', startSec: 11.6, durationSec: 3, props: { who: 'ece', ifade: 'goz-devirme', thought: 'Noktayı yanlışlıkla koydum.' } },
  ],
};
