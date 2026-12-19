import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Barlow';
import type { Script } from '@ro/pipeline/script';
import type { Question } from '@ro/pipeline/formats/yarisma';
import { Backdrop } from '../../components/Backdrop';
import { SAFE } from '../../layout';
import { LangContext, STRINGS } from '../../strings';
import { timeline } from '../hikaye-anlatimi/props';

const { fontFamily } = loadFont('normal', { weights: ['600', '800'], subsets: ['latin', 'latin-ext'] });
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Burgundy page, cream paper, gold accent, green for the right answer. */
const T = { bg: '#4A1526', text: '#FBF3E4', accent: '#F2C14E', secondary: '#3DBE8B' };
const LEVELS = ['easy', 'medium', 'hard'] as const;

export const quizTimeline = timeline;

/**
 * Quiz: question on a ticket card, options, a countdown along a flight path, then the right option turns green with a stamp and the explanation.
 * Question 1 and the hook are on screen from the first frame. The close asks "how many stamps?".
 */
export const Yarisma: React.FC<Script> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const strings = STRINGS[p.lang ?? 'tr']; // this component provides the language, so it reads it itself
  const family = `${fontFamily}, system-ui, sans-serif`;
  const t = timeline(p);

  const { topic, questions } = p.scenes[0]!.props as { topic: string; questions: Question[] };
  const idx = t.scenes.reduce((acc, s, i) => (frame >= s.from ? i : acc), 0);
  const scene = p.scenes[idx]!;
  const closing = scene.component === 'quiz-close';
  const round = scene.component === 'quiz-hook' ? 0 : Number(scene.props.round ?? 2);
  const answering = scene.component === 'quiz-answer';
  const local = frame - t.scenes[idx]!.from;

  // The question's countdown: for the first question it starts in the hook scene
  const countIdx = p.scenes.findIndex((s) => s.component === 'quiz-count' && s.props.round === round);
  const countStart = round === 0 ? 0 : t.scenes[countIdx]!.from;
  const countEnd = t.scenes[countIdx]!.from + t.scenes[countIdx]!.dur;
  const progress = interpolate(frame, [countStart, countEnd], [0, 1], clamp);
  const remaining = Math.max(1, Math.ceil((countEnd - frame) / fps));

  const q = questions[round]!;
  const enter = spring({ frame: frame - countStart, fps, config: { damping: 18, stiffness: 160 } });
  const card = round === 0 ? 1 : enter;
  const stamp = spring({ frame: local, fps, config: { damping: 11, stiffness: 220 } });
  const twoOptions = q.options.length === 2;
  const stamps = closing ? 3 : round + (answering ? 1 : 0);

  // Speech spans (frames). None means silent mode: music and effects at full level.
  const speech = p.scenes.flatMap((sc, i) => (sc.audio ? [[t.scenes[i]!.from, t.scenes[i]!.from + Math.ceil(sc.audio.durationSec * fps)] as const] : []));
  const voiced = speech.length > 0;
  const speaking = (f: number) => speech.some(([a, b]) => f >= a && f < b);
  const music = (f: number) => {
    if (!voiced) return 0.45;
    const low = (p.voice?.musicVolume ?? 0.1) * 0.65;
    const k = Math.max(...speech.map(([a, b]) => interpolate(f, [a - 6, a, b, b + 6], [0, 1, 1, 0], clamp)));
    return interpolate(k, [0, 1], [Math.min(0.3, low * 2.5), low]);
  };

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
      <AbsoluteFill style={{ background: T.bg, color: T.text, fontFamily: family }}>
        <Backdrop backdrop={p.backdrop} bg={T.bg} />
        <Audio src={staticFile('sfx/muzik-dongu.wav')} loop volume={(f) => music(f) * interpolate(f, [0, 6, t.total - 20, t.total - 1], [0.7, 1, 1, 0], clamp)} />
        {p.scenes.map((sc, i) =>
          sc.audio ? (
            <Sequence key={`voice-${sc.id}`} from={t.scenes[i]!.from} layout="none">
              <Audio src={staticFile(sc.audio.src)} />
            </Sequence>
          ) : null,
        )}
        {p.scenes.map((sc, i) => {
          if (sc.component === 'quiz-answer') {
            return (
              <Sequence key={sc.id} from={t.scenes[i]!.from} layout="none">
                <Audio src={staticFile('sfx/ding.wav')} volume={voiced ? 0.3 : 0.7} />
              </Sequence>
            );
          }
          if (sc.component !== 'quiz-count') return null;
          const k = Number(sc.props.round);
          const start = k === 0 ? 0 : t.scenes[i]!.from;
          const end = t.scenes[i]!.from + t.scenes[i]!.dur;
          const ticks = Array.from({ length: Math.floor((end - start) / fps) }, (_, n) => end - (n + 1) * fps);
          return (
            <React.Fragment key={sc.id}>
              {k > 0 && (
                <Sequence from={start} layout="none">
                  <Audio src={staticFile('sfx/whoosh.wav')} volume={voiced ? 0.2 : 0.4} />
                </Sequence>
              )}
              {ticks.map((from, n) => (
                <Sequence key={from} from={from} durationInFrames={fps} layout="none">
                  <Audio src={staticFile(n === 0 ? 'sfx/tick-son.wav' : 'sfx/tick.wav')} volume={speaking(from) ? 0.15 : 0.55} />
                </Sequence>
              ))}
            </React.Fragment>
          );
        })}

        {/* Top strip: the topic and the stamps collected so far */}
        <div style={{ position: 'absolute', top: SAFE.top, left: SAFE.left, right: SAFE.right, height: 90, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: 3, color: T.accent, whiteSpace: 'nowrap' }}>{topic.toLocaleUpperCase(p.lang === 'en' ? 'en' : 'tr')}</div>
          <div style={{ display: 'flex', gap: 14 }}>
            {[0, 1, 2].map((i) => (
              <MiniStamp key={i} filled={i < stamps} color={T.accent} page={T.bg} no={i + 1} />
            ))}
          </div>
        </div>

        {!closing && (
          <>
            {/* Ticket card */}
            <div style={{ position: 'absolute', top: 340, left: SAFE.left, right: SAFE.right, height: 400, borderRadius: 36, background: T.text, color: T.bg, opacity: card, translate: `${(1 - card) * 80}px 0` }}>
              <div style={{ height: 96, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 44px', fontSize: 34, fontWeight: 800, letterSpacing: 4 }}>
                <span>{strings.question} {round + 1}/3</span>
                <span style={{ opacity: 0.65 }}>{strings[LEVELS[round]!]}</span>
              </div>
              <div style={{ borderTop: `5px dashed ${T.bg}55`, margin: '0 36px' }} />
              <div style={{ position: 'absolute', top: 72, left: -28, width: 56, height: 56, borderRadius: 28, background: T.bg }} />
              <div style={{ position: 'absolute', top: 72, right: -28, width: 56, height: 56, borderRadius: 28, background: T.bg }} />
              <div style={{ height: 298, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 44px', textAlign: 'center', fontSize: 68, fontWeight: 800, lineHeight: 1.1 }}>{q.question}</div>
            </div>

            {/* Options */}
            <div style={{ position: 'absolute', top: 780, left: SAFE.left, right: SAFE.right, display: 'flex', flexDirection: 'column', gap: 26 }}>
              {q.options.map((o, i) => {
                const right = answering && i === q.correct;
                return (
                  <div
                    key={`${round}-${o}`}
                    style={{
                      height: twoOptions ? 207 : 129,
                      borderRadius: 30,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 34,
                      padding: '0 34px',
                      background: right ? T.secondary : 'rgba(251,243,228,0.10)',
                      border: `4px solid ${right ? T.secondary : 'rgba(251,243,228,0.38)'}`,
                      color: right ? T.bg : T.text,
                      opacity: answering && !right ? 0.32 : 1,
                      scale: right ? 1 + 0.03 * stamp : 1,
                    }}
                  >
                    <div style={{ width: 80, height: 80, borderRadius: 40, flexShrink: 0, background: right ? T.bg : T.accent, color: right ? T.secondary : T.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 46, fontWeight: 800 }}>
                      {OPTION_LETTERS[i]}
                    </div>
                    <div style={{ fontSize: twoOptions ? 78 : 60, fontWeight: 800 }}>{o}</div>
                  </div>
                );
              })}
            </div>

            {scene.component === 'quiz-hook' ? (
              <div style={{ position: 'absolute', top: 1290, left: SAFE.left, right: SAFE.right, height: 180, borderRadius: 30, background: T.accent, color: T.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 30px', fontSize: 62, fontWeight: 800, lineHeight: 1.08 }}>
                {scene.voiceover}
              </div>
            ) : answering ? (
              <div style={{ position: 'absolute', top: 1285, left: SAFE.left, right: SAFE.right, textAlign: 'center' }}>
                <div style={{ fontSize: 50, fontWeight: 600, lineHeight: 1.18 }}>{q.explanation}</div>
                <div style={{ fontSize: 30, fontWeight: 600, opacity: 0.6, marginTop: 14 }}>{strings.source}: {q.sourceName}</div>
              </div>
            ) : (
              <Flight progress={progress} remaining={remaining} color={T.accent} ink={T.text} />
            )}

            {answering && (
              <div style={{ position: 'absolute', top: 668, right: SAFE.right - 60, rotate: '-14deg', scale: 2 - stamp, opacity: Math.min(1, stamp) }}>
                <BigStamp color={T.secondary} page={T.bg} top={strings.answer} bottom={OPTION_LETTERS[q.correct]!} />
              </div>
            )}
          </>
        )}

        {closing && (
          <div style={{ position: 'absolute', top: 500, left: SAFE.left, right: SAFE.right, textAlign: 'center', opacity: spring({ frame: local, fps, config: { damping: 16 } }) }}>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 28 }}>
              {[-12, 6, -4].map((angle, i) => (
                <div key={angle} style={{ rotate: `${angle}deg` }}>
                  <BigStamp color={T.accent} page={T.bg} top={strings.stamp} bottom={String(i + 1)} />
                </div>
              ))}
            </div>
            <div style={{ fontSize: 112, fontWeight: 800, lineHeight: 1.05, marginTop: 90 }}>{scene.onScreenText}</div>
            <div style={{ fontSize: 50, fontWeight: 600, color: T.accent, marginTop: 44 }}>{String(scene.props.sub ?? strings.quizEnd)}</div>
          </div>
        )}
      </AbsoluteFill>
    </LangContext.Provider>
  );
};

const OPTION_LETTERS = 'ABC';

/** Countdown: a plane moves along a dashed route. */
const Flight: React.FC<{ progress: number; remaining: number; color: string; ink: string }> = ({ progress, remaining, color, ink }) => {
  const width = 1080 - SAFE.left - SAFE.right;
  const x = 40 + progress * (width - 80);
  return (
    <div style={{ position: 'absolute', top: 1270, left: SAFE.left, width }}>
      <svg width={width} height={90}>
        <line x1={0} y1={45} x2={width} y2={45} stroke={ink} strokeOpacity={0.35} strokeWidth={6} strokeDasharray="4 22" strokeLinecap="round" />
        <line x1={0} y1={45} x2={x} y2={45} stroke={color} strokeWidth={8} strokeLinecap="round" />
        <g transform={`translate(${x} 45)`}>
          <path d="M40 0 L12 -7 L-8 -36 L-19 -36 L-9 -7 L-28 -5 L-36 -16 L-43 -16 L-38 0 L-43 16 L-36 16 L-28 5 L-9 7 L-19 36 L-8 36 L12 7 Z" fill={color} />
        </g>
      </svg>
      <div style={{ textAlign: 'center', fontSize: 110, fontWeight: 800, color, lineHeight: 1.1 }}>{remaining}</div>
    </div>
  );
};

const MiniStamp: React.FC<{ filled: boolean; color: string; page: string; no: number }> = ({ filled, color, page, no }) => (
  <div style={{ width: 76, height: 76, borderRadius: 38, boxSizing: 'border-box', border: `5px ${filled ? 'solid' : 'dashed'} ${color}`, background: filled ? color : 'transparent', color: filled ? page : color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 36, fontWeight: 800, rotate: filled ? '-10deg' : '0deg' }}>
    {no}
  </div>
);

const BigStamp: React.FC<{ color: string; page: string; top: string; bottom: string }> = ({ color, page, top, bottom }) => (
  <div style={{ width: 230, height: 230, borderRadius: 115, background: page, border: `9px solid ${color}`, boxSizing: 'border-box', padding: 10 }}>
    <div style={{ width: '100%', height: '100%', borderRadius: 100, border: `4px dashed ${color}`, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color }}>
      <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: 4 }}>{top}</div>
      <div style={{ fontSize: 92, fontWeight: 800, lineHeight: 1 }}>{bottom}</div>
    </div>
  </div>
);
