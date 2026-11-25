// The whole film: scenes in timeline order, burned-in captions on top, sound cues.
import React from "react";
import { AbsoluteFill, Audio, Sequence, getStaticFiles, interpolate, staticFile } from "remotion";
import { Captions } from "./components/Captions";
import { APP_STAGE_DUR, APP_STAGE_FROM, AppStage } from "./scenes/AppStage";
import { S0Cover } from "./scenes/S0Cover";
import { S10Outro } from "./scenes/S10Outro";
import { S1Scan } from "./scenes/S1Scan";
import { S1bTitle } from "./scenes/S1bTitle";
import { S2Hybrid } from "./scenes/S2Hybrid";
import { S8aAndroid } from "./scenes/S8aAndroid";
import { S8bCard } from "./scenes/S8bCard";
import { S8cProof } from "./scenes/S8cProof";
import { C } from "./theme";
import { NARRATION, SFX, SHOTS } from "./timeline";

/** Voice starts this many frames after its caption appears (matches LEAD in scripts/tts.py). */
const VOICE_LEAD = 4;

const MG: { id: keyof typeof SHOTS; Comp: React.FC }[] = [
  { id: "s0", Comp: S0Cover },
  { id: "s1", Comp: S1Scan },
  { id: "s1b", Comp: S1bTitle },
  { id: "s2", Comp: S2Hybrid },
  { id: "s8a", Comp: S8aAndroid },
  { id: "s8c", Comp: S8cProof },
  { id: "s8b", Comp: S8bCard },
  { id: "s10", Comp: S10Outro },
];

export const Film: React.FC<{ sfx: boolean; voice: boolean }> = ({ sfx, voice }) => {
  const files = new Set(getStaticFiles().map((f) => f.name));
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <Sequence from={APP_STAGE_FROM} durationInFrames={APP_STAGE_DUR}>
        <AppStage />
      </Sequence>
      {MG.map(({ id, Comp }) => (
        <Sequence key={id} from={SHOTS[id].from} durationInFrames={SHOTS[id].dur}>
          <Comp />
        </Sequence>
      ))}
      <Captions />
      {sfx &&
        SFX.filter((s) => files.has(s.src)).map((s) => (
          <Sequence key={s.id} from={s.from} durationInFrames={s.durationInFrames}>
            <Audio
              src={staticFile(s.src)}
              volume={(f) =>
                s.fadeOut && s.durationInFrames
                  ? s.volume *
                    interpolate(f, [s.durationInFrames - s.fadeOut, s.durationInFrames], [1, 0], {
                      extrapolateLeft: "clamp",
                      extrapolateRight: "clamp",
                    })
                  : s.volume
              }
            />
          </Sequence>
        ))}
      {voice &&
        NARRATION.filter((n) => files.has(`audio/voice/${n.id}.wav`)).map((n) => (
          <Sequence
            key={n.id}
            from={n.from + VOICE_LEAD}
            durationInFrames={n.to - n.from - VOICE_LEAD}
          >
            <Audio src={staticFile(`audio/voice/${n.id}.wav`)} />
          </Sequence>
        ))}
    </AbsoluteFill>
  );
};
