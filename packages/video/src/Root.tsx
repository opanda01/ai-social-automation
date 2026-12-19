import React from 'react';
import { Composition } from 'remotion';
import { FPS, H, W } from './layout';
import { GeriSayim } from './formats/geri-sayim/GeriSayim';
import { GeriSayimProps, timeline } from './formats/geri-sayim/props';
import sample from '../samples/geri-sayim-01.json';
import { PsyStory } from './formats/hikaye-anlatimi/PsyStory';
import { SahneKontrol } from './formats/hikaye-anlatimi/SahneKontrol';
import { PsyStoryProps, timeline as storyTimeline } from './formats/hikaye-anlatimi/props';
import storySample from '../samples/psy-story-01.json';
import { TEST_YAYIN_SANIYE, TestYayin } from './formats/test-yayin/TestYayin';
import { geriSayimFromScript } from './formats/geri-sayim/fromScript';
import { KimYalan } from './formats/kim-yalan/KimYalan';
import { KarakterSayfasi } from './characters/KarakterSayfasi';
import { PsyMyth, mythTimeline } from './formats/mit-gercek/PsyMyth';
import { MitDraft, mitToScript } from '@ro/pipeline/formats/mit-gercek';
import { ScriptSchema } from '@ro/pipeline/script';
import { ExplainerScript } from '@ro/pipeline/formats/anlatim';
import { AdimDraft, adimToScript } from '@ro/pipeline/formats/adim-adim';
import { AdimAdim, stepsTimeline } from './formats/adim-adim/AdimAdim';
import stepsSample from '../samples/adim-adim-01.json';

const STEPS_ORNEK = adimToScript(AdimDraft.parse(stepsSample.draft));
import { BeklentiDraft, beklentiToScript } from '@ro/pipeline/formats/beklenti-gercek';
import { BeklentiGercek, beklentiTimeline } from './formats/beklenti-gercek/BeklentiGercek';
import expectationSample from '../samples/beklenti-gercek-01.json';

const EXPECTATION_ORNEK = beklentiToScript(BeklentiDraft.parse(expectationSample.draft));
import { DAMGA_ID, YarismaDraft, yarismaToScript } from '@ro/pipeline/formats/yarisma';
import { Yarisma, quizTimeline } from './formats/yarisma/Yarisma';
import quizSample from '../samples/yarisma-01.json';

const QUIZ_ORNEK = yarismaToScript(YarismaDraft.parse(quizSample.draft), DAMGA_ID);
import { MontageDraft, montageToScript } from '@ro/pipeline/formats/klip-montaj';
import { KlipMontaj, montageTimeline } from './formats/klip-montaj/KlipMontaj';
import montageSample from '../samples/klip-montaj-01.json';

// Preview clips are not shipped: put three mp4 files at public/klip/ornek/01.mp4 ... 03.mp4, or use studio.createMontage in the library.
import { buildCubesScript } from '@ro/pipeline/formats/kup-sayma';
import { KupSayma, cubesTimeline } from './formats/kup-sayma/KupSayma';

import { AnlatiDraft, anlatiToScript } from '@ro/pipeline/formats/anlati';
import { Anlati, narrationTimeline } from './formats/anlati/Anlati';
import narrationSample from '../samples/anlati-01.json';

import { CiftAnlatiDraft, ciftAnlatiToScript } from '@ro/pipeline/formats/cift-anlati';
import { CiftAnlati, pairTimeline } from './formats/cift-anlati/CiftAnlati';
import pairSample from '../samples/cift-anlati-01.json';

const PAIR_ORNEK = ciftAnlatiToScript(CiftAnlatiDraft.parse(pairSample.draft), 'en');
const NARRATION_ORNEK = anlatiToScript(AnlatiDraft.parse(narrationSample.draft));
const CUBES_ORNEK = buildCubesScript([[4, 3, 2, 1], [3, 3, 1, 1], [2, 1, 1, 0], [1, 1, 0, 0]], 'en');
const MONTAGE_ORNEK = montageToScript(MontageDraft.parse(montageSample.draft), [1, 2, 3].map((i) => ({ src: `klip/ornek/0${i}.mp4`, durationSec: 8 })));
import mitSample from '../../../niches/senaryolar/psikoloji/mit-yuzde-on-beyin.json';

const MIT_ORNEK = mitToScript(MitDraft.parse(mitSample.taslak));
import { MESAJLASMA_ORNEK, Mesajlasma, MesajlasmaGirdi, totalFrames as mesajTotal } from './formats/mesajlasma/Mesajlasma';
import { KIM_YALAN_ORNEK, kimYalanFromScript } from './formats/kim-yalan/fromScript';
import { KimYalanProps, timeline as kyTimeline } from './formats/kim-yalan/props';

export const Root: React.FC = () => (
  <>
    <Composition
      id="GeriSayim"
      component={GeriSayim}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={timeline(GeriSayimProps.parse(sample)).total}
      defaultProps={GeriSayimProps.parse(sample)}
      calculateMetadata={({ props }) => {
        const p = GeriSayimProps.parse(props); // geçersiz bulmaca render'a girmez
        return { durationInFrames: timeline(p).total, props: p };
      }}
    />
    {/* Any topic: same template as the story, other rules */}
    <Composition
      id="Explainer"
      component={PsyStory}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={storyTimeline(PsyStoryProps.parse(storySample)).total}
      defaultProps={PsyStoryProps.parse(storySample)}
      calculateMetadata={({ props }) => {
        const p = ExplainerScript.parse(props);
        return { durationInFrames: storyTimeline(p).total, props: p };
      }}
    />
    {/* Geliştirici aracı: sahne çizimlerini kare kare kontrol */}
    <Composition id="SahneKontrol" component={SahneKontrol} width={1500} height={1700} fps={30} durationInFrames={1} defaultProps={{ satirlar: [], zamanlar: [0.3, 1.5, 3, 4.5] }} />
    <Composition
      id="PsyStory"
      component={PsyStory}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={storyTimeline(PsyStoryProps.parse(storySample)).total}
      defaultProps={PsyStoryProps.parse(storySample)}
      calculateMetadata={({ props }) => {
        const p = PsyStoryProps.parse(props); // şemaya uymayan senaryo render'a girmez
        return { durationInFrames: storyTimeline(p).total, props: p };
      }}
    />
    {/* Üretim hattı: girdi Script (seslendirilmiş), şablon ayarlarına çevrilir */}
    <Composition
      id="GeriSayimSesli"
      component={GeriSayim}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={timeline(GeriSayimProps.parse(sample)).total}
      defaultProps={GeriSayimProps.parse(sample)}
      calculateMetadata={({ props }) => {
        const p = geriSayimFromScript(props);
        return { durationInFrames: timeline(p).total, props: p };
      }}
    />
    <Composition
      id="KimYalan"
      component={KimYalan}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={kyTimeline(KIM_YALAN_ORNEK).total}
      defaultProps={KIM_YALAN_ORNEK}
      calculateMetadata={({ props }) => {
        const p = KimYalanProps.parse(props);
        return { durationInFrames: kyTimeline(p).total, props: p };
      }}
    />
    {/* Üretim hattı: girdi Script (seslendirilmiş) */}
    <Composition
      id="KimYalanSesli"
      component={KimYalan}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={kyTimeline(KIM_YALAN_ORNEK).total}
      defaultProps={KIM_YALAN_ORNEK}
      calculateMetadata={({ props }) => {
        const p = kimYalanFromScript(props);
        return { durationInFrames: kyTimeline(p).total, props: p };
      }}
    />
    {/* Üretim hattı ve önizleme: girdi Script (seslendirilmiş ya da değil) */}
    <Composition
      id="Mesajlasma"
      component={Mesajlasma}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={mesajTotal(MESAJLASMA_ORNEK)}
      defaultProps={MESAJLASMA_ORNEK}
      calculateMetadata={({ props }) => {
        const p = MesajlasmaGirdi.parse(props);
        return { durationInFrames: mesajTotal(p), props: p };
      }}
    />
    {/* Üretim hattı ve önizleme: girdi Script (seslendirilmiş ya da değil) */}
    <Composition
      id="PsyMyth"
      component={PsyMyth}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={mythTimeline(MIT_ORNEK).total}
      defaultProps={MIT_ORNEK}
      calculateMetadata={({ props }) => {
        const p = ScriptSchema.parse(props);
        return { durationInFrames: mythTimeline(p).total, props: p };
      }}
    />
    {/* Step by step: input is a Script (voiced or not) */}
    <Composition
      id="AdimAdim"
      component={AdimAdim}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={stepsTimeline(STEPS_ORNEK).total}
      defaultProps={STEPS_ORNEK}
      calculateMetadata={({ props }) => {
        const p = ScriptSchema.parse(props);
        return { durationInFrames: stepsTimeline(p).total, props: p };
      }}
    />
    {/* Expectation vs reality: input is a Script (voiced or not) */}
    <Composition
      id="BeklentiGercek"
      component={BeklentiGercek}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={beklentiTimeline(EXPECTATION_ORNEK).total}
      defaultProps={EXPECTATION_ORNEK}
      calculateMetadata={({ props }) => {
        const p = ScriptSchema.parse(props);
        return { durationInFrames: beklentiTimeline(p).total, props: p };
      }}
    />
    {/* Quiz (stamp round and true/false): input is a Script (voiced or not) */}
    <Composition
      id="Yarisma"
      component={Yarisma}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={quizTimeline(QUIZ_ORNEK).total}
      defaultProps={QUIZ_ORNEK}
      calculateMetadata={({ props }) => {
        const p = ScriptSchema.parse(props);
        return { durationInFrames: quizTimeline(p).total, props: p };
      }}
    />
    {/* Clip montage: the clips are files in public/ (the library copies yours there) */}
    <Composition
      id="KlipMontaj"
      component={KlipMontaj}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={montageTimeline(MONTAGE_ORNEK).total}
      defaultProps={MONTAGE_ORNEK}
      calculateMetadata={({ props }) => {
        const p = ScriptSchema.parse(props);
        return { durationInFrames: montageTimeline(p).total, props: p };
      }}
    />
    {/* "How many cubes?" (3D): input is a Script made by code (puzzle: 'cubes') */}
    <Composition
      id="KupSayma"
      component={KupSayma}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={cubesTimeline(CUBES_ORNEK).total}
      defaultProps={CUBES_ORNEK}
      calculateMetadata={({ props }) => {
        const p = ScriptSchema.parse(props);
        return { durationInFrames: cubesTimeline(p).total, props: p };
      }}
    />
    {/* Narration: one drawn scene per sentence; input is a Script (voiced or not) */}
    <Composition
      id="Anlati"
      component={Anlati}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={narrationTimeline(NARRATION_ORNEK).total}
      defaultProps={NARRATION_ORNEK}
      calculateMetadata={({ props }) => {
        const p = ScriptSchema.parse(props);
        return { durationInFrames: narrationTimeline(p).total, props: p };
      }}
    />
    {/* Couple dialog: two drawn characters, one line per scene */}
    <Composition
      id="CiftAnlati"
      component={CiftAnlati}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={pairTimeline(PAIR_ORNEK).total}
      defaultProps={PAIR_ORNEK}
      calculateMetadata={({ props }) => {
        const p = ScriptSchema.parse(props);
        return { durationInFrames: pairTimeline(p).total, props: p };
      }}
    />
    <Composition id="KarakterSayfasi" component={KarakterSayfasi} width={2040} height={1110} fps={FPS} durationInFrames={1} />
    <Composition
      id="TestYayin"
      component={TestYayin}
      width={W}
      height={H}
      fps={FPS}
      durationInFrames={TEST_YAYIN_SANIYE * FPS}
      defaultProps={{ ust: 'YAKINDA', baslik: 'Her gün bir psikoloji hikâyesi', alt: 'Tarihten kısa hikâyeler ve arkalarındaki bilim.' }}
    />
  </>
);
