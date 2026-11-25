// Scene 8a — the same app on Android: three stills from a Galaxy S24 (fictional sample NDA).
// Stills only. That phone has no on-device model, so the card claims Topics only and nothing more.
import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { EASE, ramp, softShadow } from "../lib/Polish";
import { C, FONTS } from "../theme";

const EYEBROW = "ALSO ON ANDROID";
const HEADLINE = "On this phone, only clause topics go online.";
const SHOTS_ON_PHONE = ["upload-topics-only", "analysis", "privacy-summary"];
/** Screen size keeps the 1080×1999 aspect of the cropped screenshots. */
const SCREEN = { w: 330, h: 611 } as const;
const BEZEL = 12;
const GAP = 96;
const PHONE_TOP = 244;
/** The image is drawn slightly wider than the screen so the scroll bar at its right edge is cut. */
const OVERSCAN = 1.014;
const STAGGER = 7;

export const S8aAndroid: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames: duration } = useVideoConfig();
  const fadeOut = 1 - ramp(frame, duration - 8, 8, EASE.exit);
  const head = ramp(frame, 0, 12, EASE.out);

  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse 70% 60% at 50% 10%, rgba(255,255,255,0.7), rgba(255,255,255,0) 70%)",
        }}
      />
      <div style={{ position: "absolute", inset: 0, opacity: fadeOut }}>
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 70,
            textAlign: "center",
            opacity: head,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.mono,
              fontWeight: 700,
              fontSize: 26,
              letterSpacing: "0.14em",
              color: C.device,
            }}
          >
            {EYEBROW}
          </div>
          <div
            style={{
              fontFamily: FONTS.serif,
              fontWeight: 600,
              fontSize: 58,
              color: C.ink,
              marginTop: 14,
            }}
          >
            {HEADLINE}
          </div>
        </div>

        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: PHONE_TOP,
            display: "flex",
            justifyContent: "center",
            gap: GAP,
          }}
        >
          {SHOTS_ON_PHONE.map((name, i) => {
            const t = ramp(frame, 4 + i * STAGGER, 18, EASE.snappy);
            return (
              <div
                key={name}
                style={{
                  padding: BEZEL,
                  borderRadius: 44,
                  background: C.ink,
                  boxShadow: softShadow(2),
                  opacity: t,
                  transform: `translateY(${((1 - t) * 48).toFixed(2)}px)`,
                }}
              >
                <div
                  style={{
                    width: SCREEN.w,
                    height: SCREEN.h,
                    borderRadius: 32,
                    overflow: "hidden",
                  }}
                >
                  <Img
                    src={staticFile(`android/${name}.png`)}
                    style={{ display: "block", width: SCREEN.w * OVERSCAN }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
