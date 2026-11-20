// Burned-in English captions, read from the timeline. Same text is exported to SRT (npm run srt).
import React from "react";
import { useCurrentFrame } from "remotion";
import { EASE, ramp } from "../lib/Polish";
import { C, CAPTION_Y, FONTS } from "../theme";
import { CAPTIONS } from "../timeline";

const FADE = 6;
/** aesthetic-rules: on-screen reading text ≥56px. Long lines shrink just enough to fit. */
const SIZE = 56;
const MAX_W = 1720;
const AVG_CHAR_EM = 0.5;

export const Captions: React.FC = () => {
  const f = useCurrentFrame();
  const cue = CAPTIONS.find((c) => f >= c.from && f < c.to);
  if (!cue) return null;
  const inT = ramp(f, cue.from, FADE, EASE.out);
  const outT = 1 - ramp(f, cue.to - FADE, FADE, EASE.out);
  const t = Math.min(inT, outT);
  const size = Math.min(SIZE, Math.floor(MAX_W / (cue.text.length * AVG_CHAR_EM)));
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: CAPTION_Y,
        height: 82,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          opacity: t,
          transform: `translateY(${((1 - inT) * 8).toFixed(2)}px)`,
          fontFamily: FONTS.sans,
          fontWeight: 600,
          fontSize: size,
          letterSpacing: "-0.01em",
          color: C.ink,
          whiteSpace: "nowrap",
        }}
      >
        {cue.text}
      </div>
    </div>
  );
};
