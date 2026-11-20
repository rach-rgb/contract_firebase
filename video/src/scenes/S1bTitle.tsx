// Scene 1b — blur-slide, adapted from demos/typography/blur-slide/BlurSlide.tsx.
// Words float out of focus: opacity, y and blur share one progress p on EASE.out. Headline 4f apart,
// the accent phrase lands last with a longer window; the subtitle overlaps the headline's tail.
import React from "react";
import { useCurrentFrame } from "remotion";
import { alpha } from "../lib/Look";
import { EASE, ramp } from "../lib/Polish";
import { LogoMark } from "../components/Icons";
import { C, FONTS } from "../theme";

const LEFT = 168;
const DUR = 180;

type Word = {
  text: string;
  start: number;
  dur: number;
  style?: React.CSSProperties;
  track?: [number, number];
};

const Words: React.FC<{
  words: Word[];
  dy: number;
  blur: number;
  gap: string;
  style: React.CSSProperties;
}> = ({ words, dy, blur, gap, style }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap, whiteSpace: "nowrap", ...style }}>
      {words.map((w, i) => {
        const p = ramp(frame, w.start, w.dur, EASE.out);
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              opacity: p,
              transform: `translateY(${((1 - p) * dy).toFixed(2)}px)`,
              filter: p >= 0.999 ? undefined : `blur(${((1 - p) * blur).toFixed(2)}px)`,
              letterSpacing: w.track
                ? `${(w.track[0] + (w.track[1] - w.track[0]) * p).toFixed(4)}em`
                : undefined,
              ...w.style,
            }}
          >
            {w.text}
          </span>
        );
      })}
    </div>
  );
};

const H1_A: Word[] = ["Your", "NDA", "is", "confidential."].map((text, i) => ({
  text,
  start: 10 + i * 4,
  dur: 22,
}));
const H1_B: Word[] = (
  [
    { text: "AI", start: 30, dur: 22 },
    { text: "shouldn't", start: 34, dur: 22 },
    { text: "see", start: 38, dur: 22 },
    { text: "it", start: 42, dur: 22 },
    { text: "raw.", start: 46, dur: 30, track: [0.03, -0.02], style: { fontStyle: "italic" } },
  ] as Word[]
).map((w) => ({ ...w, style: { ...w.style, color: C.device } }));
const H2: Word[] = "Names, amounts and bank details never leave your browser."
  .split(" ")
  .map((text, i) => ({ text, start: 50 + i * 2.4, dur: 20 }));

export const S1bTitle: React.FC = () => {
  const frame = useCurrentFrame();
  const push = 1 + 0.03 * ramp(frame, 0, DUR - 1, EASE.smooth);
  const rule = ramp(frame, 0, 24, EASE.snappy);
  const kick = ramp(frame, 4, 18, EASE.out);
  const foot = ramp(frame, 88, 26, EASE.snappy);
  const headline: React.CSSProperties = {
    fontFamily: FONTS.serif,
    fontSize: 132,
    fontWeight: 600,
    lineHeight: 1,
    letterSpacing: "-0.03em",
    color: C.ink,
  };
  return (
    <div style={{ position: "absolute", inset: 0, background: C.paper, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse 40% 50% at 96% 100%, ${alpha(C.device, 0.07)}, ${alpha(C.device, 0)} 70%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: LEFT,
          right: LEFT,
          top: 92,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: FONTS.sans,
          fontSize: 24,
          fontWeight: 600,
          letterSpacing: "0.2em",
          color: C.muted,
          opacity: 0.4 + 0.6 * rule,
        }}
      >
        <span
          style={{ display: "flex", alignItems: "center", gap: 12, letterSpacing: 0, color: C.ink }}
        >
          <LogoMark size={30} ink={C.ink} accent={C.cloud} />
          Contract Check
        </span>
        <span>NDA REVIEW · CHROME</span>
      </div>
      <div
        style={{
          position: "absolute",
          left: LEFT,
          top: 140,
          width: 1920 - LEFT * 2,
          height: 1.5,
          background: alpha(C.ink, 0.22),
          transform: `scaleX(${rule.toFixed(4)})`,
          transformOrigin: "0 50%",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: LEFT,
          top: 972,
          width: 1920 - LEFT * 2,
          height: 1.5,
          background: alpha(C.ink, 0.18),
          transform: `scaleX(${foot.toFixed(4)})`,
          transformOrigin: "100% 50%",
        }}
      />

      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${push.toFixed(5)})`,
          transformOrigin: `${LEFT}px 560px`,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: LEFT,
            top: 320,
            display: "flex",
            alignItems: "center",
            gap: 18,
            fontFamily: FONTS.sans,
            fontSize: 30,
            fontWeight: 600,
            letterSpacing: "0.16em",
            color: C.device,
            opacity: kick,
            transform: `translateY(${((1 - kick) * 18).toFixed(2)}px)`,
            filter: kick >= 0.999 ? undefined : `blur(${((1 - kick) * 6).toFixed(2)}px)`,
          }}
        >
          <span style={{ width: 14, height: 14, background: C.device, display: "inline-block" }} />
          PRIVATE NDA REVIEW
        </div>
        <Words
          words={H1_A}
          dy={64}
          blur={18}
          gap="0.24em"
          style={{ ...headline, position: "absolute", left: LEFT - 6, top: 392 }}
        />
        <Words
          words={H1_B}
          dy={64}
          blur={18}
          gap="0.24em"
          style={{ ...headline, position: "absolute", left: LEFT - 6, top: 548 }}
        />
        <Words
          words={H2}
          dy={26}
          blur={9}
          gap="0.26em"
          style={{
            position: "absolute",
            left: LEFT,
            top: 760,
            fontFamily: FONTS.sans,
            fontSize: 44,
            fontWeight: 400,
            letterSpacing: "-0.012em",
            color: C.muted,
            lineHeight: 1.2,
          }}
        />
      </div>
    </div>
  );
};
