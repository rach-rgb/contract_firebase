// Scene 9 — fui-hud-moves · reticle-lock-on, adapted from demos/effects/fui-hud-moves/ReticleLockOn.tsx.
// Four L corners fly in from bottom-right, overshoot (2.2 → 0.94) and bite onto the result title and
// its "Reviewed on this device" badge; a label pops above. Demo timings shifted so the fly-in starts
// at local frame 0 (lock at 32). Coordinates are c9-send clip pixels (1920×1080).
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { EASE, FONT, SpeedBlur, mix, ramp } from "../lib/Polish";
import { C, FONTS } from "../theme";

/** "Analysis" title + "Reviewed on this device" badge. */
const T = { x: 660, y: 128, w: 512, h: 64 };
const PAD = 16;
const TCX = T.x + T.w / 2;
const TCY = T.y + T.h / 2;

const FLY_IN = 0;
const FLY_END = 10;
const SHRINK0 = 6;
const UNDER = 26;
const LOCK_END = 32;
const LABEL0 = LOCK_END + 2;
const LABEL_END = LOCK_END + 12;
const ARM = 40;
const THICK = 5;
const INK = C.device;

const clamp = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
const flyAt = (f: number) => {
  const t = interpolate(f, [FLY_IN, FLY_END], [0, 1], {
    easing: Easing.out(Easing.cubic),
    ...clamp,
  });
  return { x: (1 - t) * 1100, y: (1 - t) * 620 };
};
const shrinkAt = (f: number) =>
  f < UNDER
    ? mix(2.2, 0.94, ramp(f, SHRINK0, UNDER - SHRINK0, EASE.swift))
    : mix(0.94, 1, ramp(f, UNDER, LOCK_END - UNDER, EASE.out));

export const ReticleLock: React.FC = () => {
  const f = useCurrentFrame();
  const fly = flyAt(f);
  const fly0 = flyAt(f - 0.5);
  const fly1 = flyAt(f + 0.5);
  const shrink = shrinkAt(f);
  const bite = interpolate(f, [LOCK_END, LOCK_END + 1, LOCK_END + 5], [0, 1, 0], clamp);
  const hw = (T.w / 2 + PAD) * shrink - 6 * bite;
  const hh = (T.h / 2 + PAD) * shrink - 6 * bite;
  const glow = interpolate(f, [LOCK_END, LOCK_END + 3, LOCK_END + 10], [0, 0.55, 0.28], clamp);
  const focus = interpolate(f, [LOCK_END - 2, LOCK_END + 10], [0, 1], {
    easing: Easing.out(Easing.cubic),
    ...clamp,
  });
  const labelT = interpolate(f, [LABEL0, LABEL_END], [0, 1], {
    easing: Easing.out(Easing.back(1.8)),
    ...clamp,
  });
  const locked = f >= LOCK_END;
  const reticleOp = interpolate(f, [FLY_IN, FLY_IN + 3], [0, 1], clamp);

  const corners = [
    { x: TCX - hw, y: TCY - hh, sx: 1, sy: 1 },
    { x: TCX + hw, y: TCY - hh, sx: -1, sy: 1 },
    { x: TCX - hw, y: TCY + hh, sx: 1, sy: -1 },
    { x: TCX + hw, y: TCY + hh, sx: -1, sy: -1 },
  ];
  const stroke = (w: number, h: number, under: boolean): React.CSSProperties => ({
    position: "absolute",
    left: under ? -2 : 0,
    top: under ? -2 : 0,
    width: w + (under ? 4 : 0),
    height: h + (under ? 4 : 0),
    borderRadius: 4,
    background: under ? "rgba(255,255,255,0.92)" : INK,
    boxShadow: under ? "0 2px 6px rgba(16,18,40,0.18)" : "none",
  });

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {focus > 0 && (
        <div
          style={{
            position: "absolute",
            left: T.x - PAD,
            top: T.y - PAD,
            width: T.w + PAD * 2,
            height: T.h + PAD * 2,
            borderRadius: 14,
            boxShadow: `0 0 0 3000px rgba(16,24,30,${(0.1 * focus).toFixed(3)})`,
          }}
        />
      )}
      {locked && (
        <div
          style={{
            position: "absolute",
            left: T.x - PAD,
            top: T.y - PAD,
            width: T.w + PAD * 2,
            height: T.h + PAD * 2,
            borderRadius: 14,
            overflow: "hidden",
            boxShadow: `0 0 0 1.5px rgba(11,107,102,${(0.55 * focus).toFixed(3)}), 0 18px 48px -16px rgba(11,107,102,${(0.35 * focus).toFixed(3)})`,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              opacity: glow,
              background:
                "linear-gradient(180deg, rgba(255,255,255,1) 0%, rgba(255,255,255,0.55) 60%, rgba(255,255,255,0.35) 100%)",
            }}
          />
        </div>
      )}
      <SpeedBlur vx={fly1.x - fly0.x} vy={fly1.y - fly0.y} amount={0.3} max={22}>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            transform: `translate(${fly.x}px, ${fly.y}px)`,
            opacity: reticleOp,
          }}
        >
          {corners.map((c, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                left: c.x,
                top: c.y,
                transform: `scale(${c.sx}, ${c.sy})`,
                transformOrigin: "0 0",
              }}
            >
              <div style={stroke(ARM, THICK, true)} />
              <div style={stroke(THICK, ARM, true)} />
              <div style={stroke(ARM, THICK, false)} />
              <div style={stroke(THICK, ARM, false)} />
            </div>
          ))}
          {[0, 1].map((k) => (
            <div
              key={k}
              style={{
                position: "absolute",
                left: TCX - (k ? 1.5 : 14),
                top: TCY - (k ? 14 : 1.5),
                width: k ? 3 : 28,
                height: k ? 28 : 3,
                borderRadius: 2,
                background: INK,
                opacity: 0.8 * (1 - focus),
                boxShadow: "0 0 0 2px rgba(255,255,255,0.85)",
              }}
            />
          ))}
        </div>
      </SpeedBlur>
      {f >= LABEL0 && (
        <div
          style={{
            position: "absolute",
            left: TCX + hw - 2,
            top: TCY - hh - 4,
            transform: `translate(-100%, -100%) scale(${labelT})`,
            transformOrigin: "100% 100%",
            opacity: Math.min(1, labelT * 1.5),
            display: "flex",
            alignItems: "center",
            gap: 14,
            whiteSpace: "nowrap",
            background: "linear-gradient(180deg, #23252c 0%, #17181d 100%)",
            color: "#fff",
            fontFamily: FONTS.sans || FONT.sans,
            padding: "10px 16px 10px 14px",
            borderRadius: 12,
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,0.10), 0 0 0 1px rgba(0,0,0,0.25), 0 2px 4px rgba(16,18,24,0.18), 0 16px 32px -10px rgba(16,18,24,0.45)",
          }}
        >
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              background: "#5fd0c4",
              boxShadow: "0 0 0 4px rgba(95,208,196,0.22)",
            }}
          />
          <span style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-0.015em" }}>
            Answered on this device
          </span>
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 18,
              fontWeight: 500,
              letterSpacing: "0.08em",
              color: "rgba(255,255,255,0.6)",
              padding: "4px 8px",
              borderRadius: 6,
              background: "rgba(255,255,255,0.07)",
            }}
          >
            OFFLINE
          </span>
        </div>
      )}
    </AbsoluteFill>
  );
};
