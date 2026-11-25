import React from "react";
import { Composition } from "remotion";
import { Film } from "./Film";
import { S0Cover } from "./scenes/S0Cover";
import { S10Outro } from "./scenes/S10Outro";
import { S1Scan } from "./scenes/S1Scan";
import { S1bTitle } from "./scenes/S1bTitle";
import { S2Hybrid } from "./scenes/S2Hybrid";
import { S8aAndroid } from "./scenes/S8aAndroid";
import { S8bCard } from "./scenes/S8bCard";
import { S8cProof } from "./scenes/S8cProof";
import { H, W } from "./theme";
import { FPS, SHOTS, TOTAL } from "./timeline";

// DemoVideo is the deliverable. The per-scene compositions are for previewing one scene in the studio.
export const Root: React.FC = () => (
  <>
    <Composition
      id="DemoVideo"
      component={Film}
      defaultProps={{ sfx: true, voice: false }}
      durationInFrames={TOTAL}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="DemoVideoVoice"
      component={Film}
      defaultProps={{ sfx: true, voice: true }}
      durationInFrames={TOTAL}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="S0Cover"
      component={S0Cover}
      durationInFrames={SHOTS.s0.dur}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="S1Scan"
      component={S1Scan}
      durationInFrames={SHOTS.s1.dur}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="S1bTitle"
      component={S1bTitle}
      durationInFrames={SHOTS.s1b.dur}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="S2Hybrid"
      component={S2Hybrid}
      durationInFrames={SHOTS.s2.dur}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="S8aAndroid"
      component={S8aAndroid}
      durationInFrames={SHOTS.s8a.dur}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="S8bCard"
      component={S8bCard}
      durationInFrames={SHOTS.s8b.dur}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="S8cProof"
      component={S8cProof}
      durationInFrames={SHOTS.s8c.dur}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="S10Outro"
      component={S10Outro}
      durationInFrames={SHOTS.s10.dur}
      fps={FPS}
      width={W}
      height={H}
    />
  </>
);
