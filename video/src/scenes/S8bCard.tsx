// Scene 8b — paper-title-card, adapted from demos/typography/paper-title-card/PaperTitleCard.tsx.
// One sentence pressed onto paper word by word (scale 1.28 → 1 + blur → 0, 4f apart), one accent
// phrase in teal italic, accent underline scaleX, the whole card fades out over the last 8 frames.
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C, FONTS } from "../theme";

const WORDS: { text: string; accent?: boolean; br?: boolean }[] = [
  { text: "If" },
  { text: "the" },
  { text: "online" },
  { text: "AI" },
  { text: "can't" },
  { text: "answer,", br: true },
  { text: "this", accent: true },
  { text: "device", accent: true },
  { text: "does.", accent: true },
];

export const S8bCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames: duration } = useVideoConfig();
  const clamp = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
  const fadeOut = interpolate(frame, [duration - 8, duration], [1, 0], clamp);
  const underline = interpolate(frame, [16, 34], [0, 1], {
    ...clamp,
    easing: Easing.bezier(0.3, 0, 0.2, 1),
  });
  const subT = interpolate(frame, [10, 22], [0, 1], clamp);
  return (
    <AbsoluteFill
      style={{
        backgroundColor: C.paper,
        justifyContent: "center",
        alignItems: "center",
        backgroundImage:
          "radial-gradient(1100px 750px at 50% 42%, rgba(255,255,255,0.8), transparent 65%)",
      }}
    >
      {/* Only the words fade; the paper stays so the next scene grows out of it. */}
      <div style={{ textAlign: "center", maxWidth: 1600, opacity: fadeOut }}>
        <div
          style={{
            fontFamily: FONTS.serif,
            fontSize: 108,
            fontWeight: 600,
            lineHeight: 1.14,
            color: C.ink,
            letterSpacing: "-0.012em",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            columnGap: "0.26em",
          }}
        >
          {WORDS.map((w, i) => {
            const delay = 4 + i * 3;
            const t = interpolate(frame, [delay, delay + 9], [0, 1], {
              ...clamp,
              easing: Easing.bezier(0.2, 0.75, 0.3, 1),
            });
            return (
              <React.Fragment key={i}>
                <span
                  style={{
                    opacity: t,
                    transform: `scale(${1.28 - 0.28 * t})`,
                    filter: `blur(${(1 - t) * 7}px)`,
                    display: "inline-block",
                    fontStyle: w.accent ? "italic" : "normal",
                    color: w.accent ? C.device : undefined,
                  }}
                >
                  {w.text}
                </span>
                {w.br && <span style={{ flexBasis: "100%", height: 0 }} />}
              </React.Fragment>
            );
          })}
        </div>
        <div
          style={{
            height: 6,
            width: 220,
            margin: "38px auto 0",
            borderRadius: 3,
            background: C.device,
            transform: `scaleX(${underline})`,
          }}
        />
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 26,
            letterSpacing: "0.12em",
            color: C.muted,
            marginTop: 34,
            opacity: subT,
          }}
        >
          WORKS OFFLINE
        </div>
      </div>
    </AbsoluteFill>
  );
};
