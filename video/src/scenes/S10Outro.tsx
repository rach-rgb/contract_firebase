// Scene 10 — line-carry-transition, adapted from demos/transition/line-carry-transition/LineCarryTransition.tsx.
// The frame's other bands fall away and the bottom band thins into one 8px ink line with a tip dot.
// The camera pans 1920px while the line grows at the same speed (tip pinned at screen x 1480), the
// line runs to the right edge and settles as the ending's device | online boundary (teal | indigo).
// Then the end card rises: logo, tagline, links. Last ≥40f hold.
import React from "react";
import { AbsoluteFill, Freeze, OffthreadVideo, staticFile, useCurrentFrame } from "remotion";
import { EASE, SpeedBlur, mix, ramp, softShadow, velocity } from "../lib/Polish";
import { LogoMark } from "../components/Icons";
import { BAND, C, CARD, CLIP_SCALE, FONTS, H, W } from "../theme";
import { OUTRO, OUTRO_SETTLE } from "../timeline";

const LINE_Y = 880;
const TIP_X = 1480;
const { collapse: COLLAPSE, pan0: PAN0, pan1: PAN1, close: CLOSE } = OUTRO;

const camAt = (f: number) => 1920 * ramp(f, PAN0, PAN1 - PAN0, EASE.smooth);
const tipWorldAt = (f: number) => {
  if (f < PAN0) return TIP_X;
  if (f < PAN1) return TIP_X + camAt(f);
  return mix(TIP_X + 1920, 3840, ramp(f, PAN1, CLOSE, EASE.smooth));
};

const LAST_CLIP = "clips/b9-summary.mp4";
const LAST_FRAME = 134;

export const S10Outro: React.FC = () => {
  const f = useCurrentFrame();
  const cam = camAt(f);
  const vx = -velocity(camAt, f);
  const collapse = ramp(f, 0, COLLAPSE, EASE.snappy);
  const band = BAND * (1 - collapse);
  // Bottom band: 60px at the bottom → 8px line at LINE_Y, shortened to the tip.
  const lineTop = mix(H - BAND, LINE_Y - 4, collapse);
  const lineH = mix(BAND, 8, collapse);
  const tip = f < COLLAPSE ? mix(W, TIP_X, collapse) : tipWorldAt(f);
  const tipOn = ramp(f, COLLAPSE - 6, 6, EASE.out) * (1 - ramp(f, OUTRO_SETTLE, 6, EASE.linear));
  const split = ramp(f, OUTRO_SETTLE, 10, EASE.out);
  const cardOut = ramp(f, 0, 14, EASE.exit);
  // The end card rises while the camera is still arriving, so the pan is never empty.
  const rise = (k: number) => ramp(f, PAN1 - 30 + k * 6, 20, EASE.snappy);
  const riseStyle = (k: number): React.CSSProperties => ({
    opacity: rise(k),
    transform: `translateY(${((1 - rise(k)) * 24).toFixed(2)}px)`,
  });
  const world: React.CSSProperties = {
    position: "absolute",
    left: 0,
    top: 0,
    width: 3840,
    height: 1080,
    transform: `translateX(${(-cam).toFixed(2)}px)`,
  };

  return (
    <AbsoluteFill style={{ background: C.paper, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse 60% 50% at 50% 0%, rgba(255,255,255,0.7), rgba(255,255,255,0) 70%)",
        }}
      />

      <SpeedBlur vx={vx} amount={0.28} max={16}>
        <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
          <div style={world}>
            {/* A: the last recording frame leaves as the frame collapses. */}
            {cardOut < 1 && (
              <div
                style={{
                  position: "absolute",
                  left: CARD.x,
                  top: CARD.y,
                  width: CARD.w,
                  height: CARD.h,
                  borderRadius: 14,
                  overflow: "hidden",
                  opacity: 1 - cardOut,
                  transform: `translateY(${(-40 * cardOut).toFixed(2)}px) scale(${mix(1, 0.96, cardOut).toFixed(4)})`,
                  boxShadow: softShadow(22, { color: C.shadow, strength: 1.2 }),
                }}
              >
                <div
                  style={{
                    width: 1920,
                    height: 1080,
                    transform: `scale(${CLIP_SCALE})`,
                    transformOrigin: "0 0",
                  }}
                >
                  <Freeze frame={LAST_FRAME}>
                    <OffthreadVideo
                      src={staticFile(LAST_CLIP)}
                      muted
                      style={{ width: 1920, height: 1080, display: "block" }}
                    />
                  </Freeze>
                </div>
              </div>
            )}

            {/* B: end card (world x 1920–3840). */}
            <div
              style={{
                position: "absolute",
                left: 1920,
                top: 0,
                width: 1920,
                height: 1080,
                fontFamily: FONTS.sans,
                color: C.ink,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 210,
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 28,
                  fontWeight: 700,
                  fontSize: 96,
                  letterSpacing: "-0.02em",
                  ...riseStyle(0),
                }}
              >
                <LogoMark size={100} ink={C.ink} accent={C.cloud} />
                Contract Check
              </div>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 372,
                  textAlign: "center",
                  fontFamily: FONTS.serif,
                  fontSize: 52,
                  lineHeight: 1.3,
                  ...riseStyle(1),
                }}
              >
                <span style={{ color: C.cloud }}>Detailed online review.</span>{" "}
                <span style={{ color: C.device }}>Private on this device.</span>
              </div>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 560,
                  display: "flex",
                  justifyContent: "center",
                  gap: 72,
                  fontFamily: FONTS.mono,
                  fontWeight: 500,
                  fontSize: 32,
                  ...riseStyle(2),
                }}
              >
                {[
                  ["Try it", "contract-firebase.web.app"],
                  ["Code", "github.com/rach-rgb/contract_firebase"],
                ].map(([k, v]) => (
                  <div key={k} style={{ display: "flex", alignItems: "baseline" }}>
                    <span
                      style={{
                        fontFamily: FONTS.sans,
                        fontWeight: 600,
                        fontSize: 20,
                        letterSpacing: "0.12em",
                        textTransform: "uppercase",
                        color: C.muted,
                        marginRight: 18,
                      }}
                    >
                      {k}
                    </span>
                    {v}
                  </div>
                ))}
              </div>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 690,
                  textAlign: "center",
                  fontWeight: 500,
                  fontSize: 26,
                  color: C.muted,
                  ...riseStyle(3),
                }}
              >
                Built with Firebase AI Logic hybrid inference · Apache-2.0
              </div>
              <div
                style={{
                  position: "absolute",
                  left: 160,
                  top: LINE_Y + 34,
                  fontWeight: 600,
                  fontSize: 24,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: C.device,
                  opacity: split,
                }}
              >
                This device · Gemini Nano hides &amp; checks
              </div>
              <div
                style={{
                  position: "absolute",
                  right: 160,
                  top: LINE_Y + 34,
                  fontWeight: 600,
                  fontSize: 24,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: C.cloud,
                  opacity: split,
                }}
              >
                Online · Gemini reads clause topics
              </div>
            </div>
          </div>
        </div>
      </SpeedBlur>

      {/* Frame bands collapsing (screen space, scene start only). */}
      {band > 0.5 && (
        <>
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              right: 0,
              height: band,
              background: C.device,
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: band,
              background: C.device,
            }}
          />
          <div
            style={{
              position: "absolute",
              right: 0,
              top: 0,
              bottom: 0,
              width: band,
              background: C.device,
            }}
          />
        </>
      )}

      {/* The line: outside the blur layer, always sharp. */}
      <div style={world}>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: lineTop,
            width: tip,
            height: lineH,
            background: f < COLLAPSE ? C.device : C.ink,
          }}
        />
        {/* Settled: the boundary splits teal | indigo at the end card's centre (world x 2880). */}
        {split > 0 && (
          <>
            <div
              style={{
                position: "absolute",
                left: 1920,
                top: LINE_Y - 4,
                width: 960,
                height: 8,
                background: C.device,
                opacity: split,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 2880,
                top: LINE_Y - 4,
                width: 960,
                height: 8,
                background: C.cloud,
                opacity: split,
              }}
            />
          </>
        )}
        {tipOn > 0.001 && (
          <svg
            width={3840}
            height={1080}
            style={{ position: "absolute", inset: 0, overflow: "visible" }}
          >
            <g opacity={tipOn}>
              <circle cx={tip} cy={LINE_Y} r={30} fill={C.cloud} opacity={0.16} />
              <circle cx={tip} cy={LINE_Y} r={14} fill={C.cloud} />
            </g>
          </svg>
        )}
      </div>
    </AbsoluteFill>
  );
};
