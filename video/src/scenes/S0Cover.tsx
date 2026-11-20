// Scene 0 — cover. Introduces the project title before the problem statement starts.
// Same ledger look as the title card (S1bTitle): paper background, serif headline, teal accent.
// The logo mark drops in, the title floats into focus, then the tagline and rules close the frame.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { LogoMark } from "../components/Icons";
import { alpha } from "../lib/Look";
import { EASE, ramp } from "../lib/Polish";
import { C, FONTS } from "../theme";

const LEFT = 168;
const KICKER = "PRIVATE NDA REVIEW";
const TITLE = ["Contract", "Check"];
const TAGLINE = "Detailed online review. Private on this device.";

export const S0Cover: React.FC = () => {
  const frame = useCurrentFrame();
  const rule = ramp(frame, 0, 24, EASE.snappy);
  const mark = ramp(frame, 4, 20, EASE.out);
  const kick = ramp(frame, 12, 18, EASE.out);
  const tag = ramp(frame, 40, 22, EASE.out);
  const push = 1 + 0.03 * ramp(frame, 0, 89, EASE.smooth);

  return (
    <AbsoluteFill style={{ background: C.paper, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse 45% 55% at 96% 100%, ${alpha(C.device, 0.08)}, ${alpha(C.device, 0)} 70%)`,
        }}
      />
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
          transform: `scaleX(${rule.toFixed(4)})`,
          transformOrigin: "100% 50%",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${push.toFixed(5)})`,
          transformOrigin: `${LEFT}px 540px`,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: LEFT,
            top: 250,
            opacity: mark,
            transform: `translateY(${((1 - mark) * -24).toFixed(2)}px)`,
          }}
        >
          <LogoMark size={96} ink={C.ink} accent={C.cloud} />
        </div>
        <div
          style={{
            position: "absolute",
            left: LEFT,
            top: 398,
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
          }}
        >
          <span style={{ width: 14, height: 14, background: C.device, display: "inline-block" }} />
          {KICKER}
        </div>
        <div
          style={{
            position: "absolute",
            left: LEFT - 8,
            top: 458,
            display: "flex",
            gap: "0.24em",
            fontFamily: FONTS.serif,
            fontSize: 230,
            fontWeight: 600,
            lineHeight: 1,
            letterSpacing: "-0.035em",
            color: C.ink,
            whiteSpace: "nowrap",
          }}
        >
          {TITLE.map((word, i) => {
            const p = ramp(frame, 16 + i * 8, 26, EASE.out);
            return (
              <span
                key={word}
                style={{
                  display: "inline-block",
                  opacity: p,
                  color: i === 1 ? C.device : C.ink,
                  fontStyle: i === 1 ? "italic" : undefined,
                  transform: `translateY(${((1 - p) * 70).toFixed(2)}px)`,
                  filter: p >= 0.999 ? undefined : `blur(${((1 - p) * 18).toFixed(2)}px)`,
                }}
              >
                {word}
              </span>
            );
          })}
        </div>
        <div
          style={{
            position: "absolute",
            left: LEFT,
            top: 750,
            fontFamily: FONTS.sans,
            fontSize: 44,
            fontWeight: 400,
            letterSpacing: "-0.012em",
            color: C.muted,
            opacity: tag,
            transform: `translateY(${((1 - tag) * 22).toFixed(2)}px)`,
          }}
        >
          {TAGLINE}
        </div>
      </div>
    </AbsoluteFill>
  );
};
