import { LangContext, useLang, useStrings } from '../../strings';
import React from 'react';
import { Backdrop } from '../../components/Backdrop';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Script } from '@ro/pipeline/script';
import { FPS, SAFE, W } from '../../layout';
import { storyTheme as T, storyThemeVars } from '../../themes/psikoloji';
import { ScaleIcon, StoryArt } from './Art';
import { KilitIkon, SahneArt } from './Sahne';
import { Altyazi } from '../../components/Altyazi';
import { type CoverProps, type LessonProps, type QuestionProps, type SceneProps, estimateWords, timeline } from './props';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
type Scene = Script['scenes'][number];

/** Seslendirme yokken fon müziği düzeyi. Seslendirilmiş senaryoda voice.musicVolume kullanılır (konuşmanın ~20 dB altı). */
const MUSIC_VOLUME = 0.22;

/** Çizim alanı (ekran pikseli): üst metin ile altyazı arasında; altyazıyla çakışmaz. */
const ART = { top: 380, height: 860 } as const;
const COVER_ART = { top: 540, height: 700 } as const;

/**
 * Hikâye Anlatımı (psy-story), §10.1.
 * Akış: merak kancası (kapak) → hikâye → dönüm noktası → psikoloji bağlantısı → izleyiciye soru.
 * Son 0,8 sn kapak çizimine döner (döngü).
 */
export const PsyStory: React.FC<Script> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = timeline(p);
  // Seslendirilmiş senaryoda gerçek kelime zamanları; yoksa metinden tahmin
  // Sahne başına kelimeler (altyazı sayfası sahne sınırını aşmasın diye ayrı tutulur)
  const words = p.scenes.map((sc) => sc.words ?? estimateWords(sc.voiceover, sc.startSec, sc.durationSec));
  const musicVolume = p.voice?.musicVolume ?? MUSIC_VOLUME;

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
    <AbsoluteFill style={{ ...storyThemeVars(p.theme), background: T.paper, color: T.ink, fontFamily: T.body }}>
      <Paper />
      <Backdrop backdrop={p.backdrop} bg={T.paper} />
      <Audio src={staticFile('sfx/psy-lir-dongu.wav')} loop volume={(f) => musicVolume * interpolate(f, [0, 8, t.total - 20, t.total - 1], [0.6, 1, 1, 0], clamp)} />

      {p.scenes.map((sc, i) => {
        const st = t.scenes[i]!;
        return (
          <Sequence key={sc.id} from={st.from} durationInFrames={st.dur} name={sc.id}>
            {i > 0 && <Audio src={staticFile('sfx/psy-sayfa.wav')} volume={p.voice ? 0.25 : 0.5} />}
            {/* Giriş vurgusu: 0. saniyede halat darbesi ve gıcırtısı (ses kapalı izleyen için görüntü zaten gergin) */}
            {i === 0 && <Audio src={staticFile('sfx/psy-halat.wav')} volume={0.7} />}
            {sc.audio && <Audio src={staticFile(sc.audio.src)} />}
            <SceneView sc={sc} dur={st.dur} first={i === 0} prev={(p.scenes[i - 1]?.props as SceneProps | undefined)?.sahne} />
          </Sequence>
        );
      })}

      <Altyazi words={words} t={frame / fps} font={T.body} color={T.ink} accent={T.accent} />
    </AbsoluteFill>
    </LangContext.Provider>
  );
};

/* ------------------------------- Sahne yönlendirme ------------------------------- */

const SceneView: React.FC<{ sc: Scene; dur: number; first: boolean; prev?: SceneProps['sahne'] }> = ({ sc, dur, first, prev }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const props = sc.props as Record<string, unknown>;

  let content: React.ReactNode;
  switch (sc.component) {
    case 'story-cover':
      content = <Cover {...(props as CoverProps)} f={f} dur={dur} fps={fps} />;
      break;
    case 'story-scene':
      content = <Story {...(props as SceneProps)} prev={prev} f={f} fps={fps} dur={dur} quoteAt={quoteStart(sc, props as SceneProps, fps)} />;
      break;
    case 'story-lesson':
      content = (props as LessonProps).sahne ? (
        // Drawn lesson: concept name and picture only; the finding is in the subtitles, the source in the caption
        <>
          <Headline text={(props as LessonProps).concept} f={f} fps={fps} />
          <ArtBox><SahneArt sahne={(props as LessonProps).sahne!} f={f} dur={dur} fps={fps} /></ArtBox>
        </>
      ) : (
        <Lesson {...(props as LessonProps)} f={f} fps={fps} />
      );
      break;
    case 'story-question':
      content = <Question {...(props as QuestionProps)} f={f} fps={fps} dur={dur} />;
      break;
  }

  return (
    <AbsoluteFill>
      {sc.onScreenText && sc.component !== 'story-cover' && <Headline text={sc.onScreenText} f={first ? 999 : f} fps={fps} />}
      {content}
    </AbsoluteFill>
  );
};

/* ---------------------------------- Bileşenler ---------------------------------- */

const ArtBox: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ position: 'absolute', top: ART.top, left: 0, width: W, height: ART.height, overflow: 'hidden' }}>{children}</div>
);

/** Ekran metni (≤ 7 kelime), üst güvenli alanın hemen altında. */
const Headline: React.FC<{ text: string; f: number; fps: number }> = ({ text, f, fps }) => {
  const s = spring({ frame: f, fps, config: { damping: 16 } });
  return (
    <div style={{ position: 'absolute', top: SAFE.top + 20, left: SAFE.left, right: SAFE.right, textAlign: 'center', opacity: s, transform: `translateY(${(1 - s) * -20}px)` }}>
      <span style={{ fontFamily: T.display, fontWeight: 800, fontSize: 62, lineHeight: 1.1, letterSpacing: 0.5 }}>{text}</span>
      <div style={{ margin: '14px auto 0', height: 6, width: 160 * s, background: T.accent, borderRadius: 3 }} />
    </div>
  );
};

/**
 * Kapak çizimi: kapak karesi ve döngü karesi aynı yerleşimi kullanır.
 * `f` verilirse kapak hareketlidir (ilk saniyede hızlı yakınlaşma); verilmezse (döngü karesi) 0. saniyedeki hâli donuk çizilir.
 */
const CoverArt: React.FC<{ art: CoverProps['art']; sahne?: CoverProps['sahne']; fps: number; f?: number; dur?: number }> = ({ art, sahne, fps, f, dur }) => (
  <div style={{ position: 'absolute', top: COVER_ART.top, left: 0, width: W, height: COVER_ART.height, overflow: 'hidden' }}>
    {sahne ? (
      f === undefined ? (
        <SahneArt sahne={sahne} f={0} dur={1} fps={fps} still />
      ) : (
        <SahneArt sahne={sahne} f={f} dur={dur ?? 1} fps={fps} giris />
      )
    ) : (
      <StoryArt art={art} f={0} dur={1} fps={fps} still />
    )}
  </div>
);

/** Kapak: ilk kare tam tasarlanmış olmalı (profil ızgarası için orta 1080×1350 alanı). */
const Cover: React.FC<CoverProps & { fps: number; f: number; dur: number }> = ({ title, kicker, art, sahne, fps, f, dur }) => {
  const lang = useLang();
  return (
  <>
    <div style={{ position: 'absolute', top: SAFE.top + 30, left: SAFE.left, right: SAFE.right, textAlign: 'center' }}>
      {kicker && <div style={{ fontFamily: T.body, fontWeight: 700, fontSize: 38, letterSpacing: 6, color: T.accent, marginBottom: 12 }}>{kicker}</div>}
      {/* Uzun başlık 3 satıra taşıp çizime binmesin: 22 harften uzunsa yazı küçülür */}
      <div style={{ fontFamily: T.display, fontWeight: 800, fontSize: title.length > 22 ? 92 : 112, lineHeight: 1.0 }}>{title.toLocaleUpperCase(lang)}</div>
    </div>
    <CoverArt art={art} sahne={sahne} fps={fps} f={f} dur={dur} />
  </>
  );
};

/**
 * Söz balonu ne zaman açılsın (sahne içi kare): sözün ilk kelimesi söylendiğinde.
 * Kelime zamanı yoksa (seslendirilmemiş senaryo) sahne başından 0,5 sn sonra.
 */
function quoteStart(sc: Scene, props: SceneProps, fps: number): number {
  const fallback = Math.round(fps * 0.5);
  if (!props.quote || !sc.words?.length) return fallback;
  const norm = (w: string) => w.toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]/gu, '');
  const first = norm(props.quote.split(/\s+/)[0] ?? '');
  const hit = sc.words.find((w) => norm(w.word) === first);
  return hit ? Math.max(0, Math.round((hit.startSec - sc.startSec) * fps) - 3) : fallback;
}

const Story: React.FC<SceneProps & { prev?: SceneProps['sahne']; f: number; fps: number; dur: number; quoteAt: number }> = ({ art, sahne, prev, quote, speaker, f, fps, dur, quoteAt }) => (
  <>
    <ArtBox>{sahne ? <SahneArt sahne={sahne} prev={prev} f={f} dur={dur} fps={fps} /> : <StoryArt art={art} f={f} dur={dur} fps={fps} />}</ArtBox>
    {quote && <Quote text={quote} speaker={speaker} f={f - quoteAt} fps={fps} />}
  </>
);

/** Söz balonu: parşömen kartı, sahnenin sağ üstünde. */
const Quote: React.FC<{ text: string; speaker?: string; f: number; fps: number }> = ({ text, speaker, f, fps }) => {
  const lang = useLang();
  const s = spring({ frame: f, fps, config: { damping: 14, stiffness: 140 } });
  return (
    <div
      style={{
        position: 'absolute',
        top: 440,
        left: 440,
        width: W - 440 - SAFE.right,
        padding: '26px 30px',
        background: T.card,
        border: `4px solid ${T.ink}`,
        borderRadius: 26,
        boxShadow: `8px 8px 0 ${T.paperDark}`,
        opacity: s,
        transform: `scale(${0.85 + 0.15 * s}) rotate(${(1 - s) * -3}deg)`,
        transformOrigin: 'bottom left',
      }}
    >
      <div style={{ fontFamily: T.display, fontWeight: 600, fontSize: 46, lineHeight: 1.2 }}>“{text}”</div>
      {speaker && <div style={{ marginTop: 12, fontSize: 30, fontWeight: 700, color: T.accent, letterSpacing: 2 }}>— {speaker.toLocaleUpperCase(lang)}</div>}
    </div>
  );
};

/** Psikoloji bağlantısı: kavram adı + bulgu + kaynak etiketi (ConceptLabel + SourceChip). */
const Lesson: React.FC<LessonProps & { f: number; fps: number }> = ({ concept, finding, source, label, icon, f, fps }) => {
  const strings = useStrings();
  const lang = useLang();
  const a = spring({ frame: f - 4, fps, config: { damping: 15 } });
  const b = spring({ frame: f - Math.round(fps * 1.2), fps, config: { damping: 15 } });
  const c = spring({ frame: f - Math.round(fps * 2.2), fps, config: { damping: 15 } });
  return (
    <>
      <div style={{ position: 'absolute', top: 430, left: SAFE.left + 160, width: 600, height: 360 }}>
        {icon === 'kilit' ? <KilitIkon f={f} fps={fps} /> : <ScaleIcon f={f} fps={fps} />}
      </div>
      <div style={{ position: 'absolute', top: 820, left: SAFE.left, right: SAFE.right, textAlign: 'center' }}>
        <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: 6, color: T.accent, opacity: a }}>{label ?? strings.psychology}</div>
        <div style={{ fontFamily: T.display, fontWeight: 800, fontSize: 70, lineHeight: 1.08, marginTop: 10, opacity: a, transform: `translateY(${(1 - a) * 20}px)` }}>{concept}</div>
        <div style={{ fontSize: 44, lineHeight: 1.25, marginTop: 22, opacity: b }}>{finding}</div>
        {source && <div style={{ display: 'inline-block', marginTop: 22, padding: '6px 18px', border: `2px solid ${T.inkSoft}`, borderRadius: 999, fontSize: 24, fontWeight: 700, color: T.inkSoft, opacity: c }}>
          {lang === 'en' ? 'Source' : 'Kaynak'}: {source}
        </div>}
      </div>
    </>
  );
};

/** İzleyiciye soru + iki seçenek; son 0,8 sn kapak çizimine döner (döngü). */
const Question: React.FC<QuestionProps & { f: number; fps: number; dur: number }> = ({ options, loopArt, loopSahne, sahne, f, fps, dur }) => {
  const loopFrom = dur - Math.round(fps * 0.8);
  const loop = interpolate(f, [loopFrom, dur - 4], [0, 1], clamp);
  return (
    <>
      <div style={{ position: 'absolute', top: 520, left: SAFE.left, right: SAFE.right, display: 'flex', flexDirection: 'column', gap: 34, opacity: 1 - loop }}>
        {options.map((o, i) => {
          const s = spring({ frame: f - Math.round(fps * (0.5 + i * 0.9)), fps, config: { damping: 13 } });
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 28,
                padding: '30px 34px',
                background: T.card,
                border: `4px solid ${T.ink}`,
                borderRadius: 26,
                boxShadow: `8px 8px 0 ${T.paperDark}`,
                opacity: s,
                transform: `translateX(${(1 - s) * (i ? 80 : -80)}px)`,
              }}
            >
              <div style={{ flex: '0 0 auto', width: 84, height: 84, borderRadius: 42, background: T.accent, color: T.paper, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: T.display, fontWeight: 800, fontSize: 52 }}>
                {i ? 'B' : 'A'}
              </div>
              <div style={{ fontFamily: T.display, fontWeight: 600, fontSize: 52, lineHeight: 1.1 }}>{o}</div>
            </div>
          );
        })}
        <div style={{ textAlign: 'center', fontSize: 40, fontWeight: 700, color: T.inkSoft, marginTop: 10 }}>Yorumlara harfini yaz</div>
      </div>
      {sahne && (
        <div style={{ position: 'absolute', top: 850, left: 0, width: W, height: 400, overflow: 'hidden', opacity: 1 - loop }}>
          <SahneArt sahne={sahne} f={f} dur={dur} fps={fps} />
        </div>
      )}
      {loop > 0 && (
        <AbsoluteFill style={{ opacity: loop }}>
          <CoverArt art={loopArt} sahne={loopSahne} fps={fps} />
        </AbsoluteFill>
      )}
    </>
  );
};

/* ------------------------------ Doku ve notlar ------------------------------ */

/** Eski kâğıt dokusu: gürültü + kenar kararması. Kod ile üretilir (görsel dosyası yok). */
const Paper: React.FC = () => (
  <AbsoluteFill>
    <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
      <filter id="paper-noise">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={3} seed={7} />
        <feColorMatrix values="0 0 0 0 0.36  0 0 0 0 0.26  0 0 0 0 0.16  0 0 0 0.10 0" />
      </filter>
      <filter id="paper-blotch">
        <feTurbulence type="fractalNoise" baseFrequency="0.006" numOctaves={2} seed={3} />
        <feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.42  0 0 0 0 0.25  0 0 0 0.22 -0.04" />
      </filter>
      <rect width="100%" height="100%" filter="url(#paper-blotch)" />
      <rect width="100%" height="100%" filter="url(#paper-noise)" />
    </svg>
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(80,50,20,0.28) 100%)' }} />
  </AbsoluteFill>
);


export { FPS };
