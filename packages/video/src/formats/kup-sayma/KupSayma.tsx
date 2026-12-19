import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import React, { useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import type { Script } from '@ro/pipeline/script';
import { columns, heightsIssues, total, type Heights } from '@ro/pipeline/formats/kup-sayma';
import { H, SAFE, W } from '../../layout';
import { LangContext, STRINGS } from '../../strings';
import { PUZZLE_THEMES, themeOf } from '@ro/pipeline/themes';
import { theme } from '../../themes/mantik-bulmacalari';
import { timeline } from '../hikaye-anlatimi/props';

export const cubesTimeline = timeline;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const ease = (t: number) => t * t * (3 - 2 * t);

const SCENE_Y = 80; // how far the scene sits below the screen centre (px)

/** Camera for a frame: isometric (a slight sway) swinging to almost straight from above. */
function makeCamera(frame: number, size: number, reveal: number, countFrom: number) {
  const k = ease(interpolate(frame, [reveal, countFrom], [0, 1], clamp));
  const sway = Math.sin((frame / reveal) * Math.PI * 2) * 0.09 * (1 - k);
  const azim = (Math.PI / 4 + sway) * (1 - k);
  const elev = THREE.MathUtils.lerp(THREE.MathUtils.degToRad(35), THREE.MathUtils.degToRad(89.9), k);
  const zoom = THREE.MathUtils.lerp(700 / (size * 1.2), 640 / size, k); // px per cube

  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, 100);
  const target = new THREE.Vector3(0, THREE.MathUtils.lerp(1.25, 0, k), 0);
  cam.position
    .set(Math.sin(azim) * Math.cos(elev), Math.sin(elev), Math.cos(azim) * Math.cos(elev))
    .multiplyScalar(30)
    .add(target);
  cam.zoom = zoom;
  cam.lookAt(target);
  cam.setViewOffset(W, H, 0, -SCENE_Y, W, H);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return cam;
}

const Rig: React.FC<{ cam: THREE.OrthographicCamera }> = ({ cam }) => {
  const set = useThree((s) => s.set);
  useLayoutEffect(() => {
    (cam as unknown as { manual: boolean }).manual = true; // R3F must not overwrite the measurements
    set({ camera: cam });
  }, [cam, set]);
  return null;
};

/**
 * "How many cubes?": think (countdown), the camera swings to the top, columns are counted one by one, the answer.
 * Moments come from the script's scenes: reveal, count and answer start where those scenes start.
 */
export const KupSayma: React.FC<Script> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const strings = STRINGS[p.lang ?? 'tr']; // this component provides the language, so it reads it itself
  // Real colour values, not CSS variables: three.js cannot read "var(--...)"
  const C = themeOf(PUZZLE_THEMES, p.theme);
  const t = timeline(p);
  const at = (component: string) => t.scenes[p.scenes.findIndex((s) => s.component === component)]!.from;
  const REVEAL = at('cubes-reveal');
  const COUNT_FROM = at('cubes-count');
  const COUNT_TO = at('cubes-answer');

  const heights = p.scenes[0]!.props.heights as Heights;
  const issues = heightsIssues(heights);
  if (issues.length) throw new Error(issues.join(' · '));

  const size = heights.length;
  const cols = useMemo(() => columns(heights), [heights]);
  const answer = total(heights);
  const cam = makeCamera(frame, size, REVEAL, COUNT_FROM);

  const step = (COUNT_TO - COUNT_FROM) / cols.length;
  const counted = frame < COUNT_FROM ? 0 : Math.min(cols.length, Math.floor((frame - COUNT_FROM) / step) + 1);
  const sum = cols.slice(0, counted).reduce((a, c) => a + c.h, 0);
  const done = frame >= COUNT_TO;
  const pop = spring({ frame: frame - COUNT_TO, fps, config: { damping: 11 } });

  const box = useMemo(() => new THREE.BoxGeometry(0.97, 0.97, 0.97), []);
  const edges = useMemo(() => new THREE.EdgesGeometry(box), [box]);
  const pos = (i: number) => i - (size - 1) / 2;
  const remaining = Math.max(1, Math.ceil((REVEAL - frame) / fps));
  const thinkSeconds = Math.floor(REVEAL / fps);

  return (
    <LangContext.Provider value={p.lang ?? 'tr'}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 55%, #262626 0%, ${C.bg} 70%)`, fontFamily: theme.font, color: C.text }}>
        <ThreeCanvas width={W} height={H} shadows="percentage" flat>
          <Rig cam={cam} />
          <ambientLight intensity={1.7} />
          <directionalLight position={[3, 10, 6]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[40, 40]} />
            <shadowMaterial opacity={0.45 * interpolate(frame, [REVEAL, COUNT_FROM], [1, 0], clamp)} />
          </mesh>
          {cols.map((c, ci) =>
            Array.from({ length: c.h }, (_, y) => (
              <group key={`${c.r}-${c.c}-${y}`} position={[pos(c.c), y + 0.5, pos(c.r)]}>
                <mesh geometry={box} castShadow receiveShadow>
                  <meshStandardMaterial color={ci < counted ? C.correct : C.accent} roughness={0.55} />
                </mesh>
                <lineSegments geometry={edges}>
                  <lineBasicMaterial color="#3A2E00" />
                </lineSegments>
              </group>
            )),
          )}
        </ThreeCanvas>

        {/* Column height labels: where a 3D point lands on screen is worked out with the same camera */}
        {cols.slice(0, counted).map((c) => {
          const v = new THREE.Vector3(pos(c.c), c.h, pos(c.r)).project(cam);
          return (
            <div key={`${c.r}-${c.c}`} style={{ position: 'absolute', left: ((v.x + 1) / 2) * W - 60, top: ((1 - v.y) / 2) * H - 50, width: 120, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 74, fontWeight: 700, color: C.bg }}>
              {c.h}
            </div>
          );
        })}

        {/* Top text: fully visible on the first frame (cover) */}
        <div style={{ position: 'absolute', top: SAFE.top, left: SAFE.left, right: SAFE.left, textAlign: 'center' }}>
          {frame < REVEAL ? (
            <>
              <div style={{ fontSize: strings.cubesHook.length > 14 ? 104 : 132, fontWeight: 700, lineHeight: 1.05, color: C.accent }}>{strings.cubesHook}</div>
              <div style={{ fontSize: 52, fontWeight: 500, marginTop: 14 }}>{strings.cubesSub}</div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 56, fontWeight: 500 }}>{done ? strings.cubesAnswer : strings.cubesGo}</div>
              <div style={{ fontSize: 190, fontWeight: 700, lineHeight: 1.05, color: C.correct, scale: done ? 0.75 + 0.25 * pop : 1 }}>{done ? answer : sum}</div>
            </>
          )}
        </div>

        {/* Bottom strip: countdown / question (inside the safe area) */}
        <div style={{ position: 'absolute', bottom: SAFE.bottom + 20, left: SAFE.left, right: SAFE.right, display: 'flex', justifyContent: 'center' }}>
          {frame < REVEAL && (
            <div style={{ width: 150, height: 150, borderRadius: 75, border: `10px solid ${C.accent}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 84, fontWeight: 700 }}>{remaining}</div>
          )}
          {done && <div style={{ background: C.accent, color: C.bg, borderRadius: 20, padding: '24px 40px', fontSize: 56, fontWeight: 700 }}>{strings.cubesAsk}</div>}
        </div>

        <Audio src={staticFile('sfx/muzik-dongu.wav')} loop volume={0.2} />
        {Array.from({ length: thinkSeconds }, (_, s) => (
          <Sfx key={s} from={s * fps} src={s >= thinkSeconds - 3 ? 'tick-son.wav' : 'tick.wav'} />
        ))}
        <Sfx from={REVEAL} src="whoosh.wav" />
        {cols.map((_, i) => (
          <Sfx key={`p${i}`} from={Math.round(COUNT_FROM + i * step)} src="pop.wav" volume={0.3} />
        ))}
        <Sfx from={COUNT_TO} src="ding.wav" />
      </AbsoluteFill>
    </LangContext.Provider>
  );
};

const Sfx: React.FC<{ from: number; src: string; volume?: number }> = ({ from, src, volume = 0.7 }) => (
  <Sequence from={from} durationInFrames={36} layout="none">
    <Audio src={staticFile(`sfx/${src}`)} volume={volume} />
  </Sequence>
);
