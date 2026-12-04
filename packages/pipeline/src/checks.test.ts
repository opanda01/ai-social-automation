import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scriptChecks } from './checks.js';
import type { Script } from './script.js';

const scene = (id: string, component: string, startSec: number, durationSec: number, voiceover: string, props: unknown = {}) => ({ id, component, startSec, durationSec, voiceover, aiGenerated: false, props });
const mk = (scenes: ReturnType<typeof scene>[]) => ({ formatId: 'hikaye-anlatimi', scenes }) as unknown as Script;
const by = (r: ReturnType<typeof scriptChecks>, name: string) => r.find((c) => c.name === name)!;

test('kanca: 2,5 sn ve 6 kelimeyi aşarsa uyarı verir', () => {
  const ok = scriptChecks(mk([scene('k', 'story-cover', 0, 2.2, 'Yalvarsam da çözmeyin, dedi.')]));
  assert.equal(by(ok, 'kanca süresi').ok, true);
  assert.equal(by(ok, 'kanca kelime sayısı').ok, true);
  const bad = scriptChecks(mk([scene('k', 'story-cover', 0, 3.1, 'Bir iki üç dört beş altı yedi sekiz.')]));
  assert.equal(by(bad, 'kanca süresi').ok, false);
  assert.equal(by(bad, 'kanca kelime sayısı').ok, false);
});

test('değişimsiz sahne: 4 sn üstü planı olmayan sahne uyarı alır, planlar aralığı böler', () => {
  const long = scriptChecks(mk([scene('a', 'story-scene', 0, 5, 'x')]));
  assert.equal(by(long, 'değişimsiz sahne').ok, false);
  const split = scriptChecks(mk([scene('a', 'story-scene', 0, 5.5, 'x', { sahne: { ogeler: [], planlar: [{ at: 2.2 }, { at: 4 }] } })]));
  assert.equal(by(split, 'değişimsiz sahne').ok, true);
  const gap = scriptChecks(mk([scene('a', 'story-scene', 0, 6, 'x', { sahne: { ogeler: [], planlar: [{ at: 1 }] } })]));
  assert.equal(by(gap, 'değişimsiz sahne').ok, false); // 1 → 6 arası 5 sn
});

test('ders sahnesi 6 sn üstüyse uyarı verir; story olmayan formatta değişimsiz kontrolü yok', () => {
  const r = scriptChecks(mk([scene('d', 'story-lesson', 0, 7.5, 'x')]));
  assert.equal(by(r, 'ders süresi').ok, false);
  const other = scriptChecks(mk([scene('m', 'myth-claim', 0, 8, 'x')]));
  assert.equal(other.some((c) => c.name === 'değişimsiz sahne'), false);
});
