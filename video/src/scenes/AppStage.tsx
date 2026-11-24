// Scenes 3–9 — the real Chrome recordings inside the data-location frame (brand-frame-snap, adapted
// from demos/effects/brand-frame-snap/BrandFrameSnap.tsx). The 60px frame grows first (19f snappy),
// then the card drops in (spring from +660px, 18° tilt). The frame colour says where the data is:
// teal = this device, indigo = online. It flips in one frame with a 3f radial white flash and a
// damped band bounce, exactly twice (CUES.flipToOnline, CUES.flipToDevice).
// Rendered from SHOTS.s3.from to the end of s9; use absolute frames from the timeline.
import React from "react";
import { Sequence, useCurrentFrame } from "remotion";
import { alpha, springAt } from "../lib/Look";
import { EASE, SpeedBlur, mix, ramp, softShadow } from "../lib/Polish";
import { CloudIcon, LaptopIcon, LogoMark } from "../components/Icons";
import { Recording } from "../components/Recording";
import { FreezeAnnotate } from "../overlays/FreezeAnnotate";
import { ReticleLock } from "../overlays/ReticleLock";
import { TraceColumn } from "../overlays/TraceColumn";
import { BAND, C, CARD, CLIP_SCALE, FONTS, H, W } from "../theme";
import { CUES, SCENES, SHOTS } from "../timeline";

const APP_SCENES = SCENES.filter((s) => s.kind === "app");
export const APP_STAGE_FROM = SHOTS.s3.from;
export const APP_STAGE_DUR = SHOTS.s9.from + SHOTS.s9.dur - SHOTS.s3.from;

const where = (abs: number) =>
  abs >= CUES.flipToOnline && abs < CUES.flipToDevice ? "online" : "device";
const lastBefore = (abs: number, cues: readonly number[]) =>
  [...cues].reverse().find((c) => abs >= c) ?? cues[0];

export const AppStage: React.FC = () => {
  const local = useCurrentFrame();
  const abs = local + APP_STAGE_FROM;
  const loc = where(abs);
  const color = loc === "online" ? C.cloud : C.device;

  // 1) Frame grows in at each entry (scene 3, and again in scene 9 after the title card).
  const entry = lastBefore(abs, CUES.frameIn);
  const grow = ramp(abs, entry - 1, 19, EASE.snappy);

  // 2) Flip: 3f radial white flash + damped band bounce + content punch.
  const flip = [CUES.flipToOnline, CUES.flipToDevice].filter((c) => abs >= c).pop();
  const since = flip === undefined ? -1 : abs - flip;
  const flash = since >= 0 && since < 3 ? 0.6 - since * 0.2 : 0;
  const bounce = since >= 0 ? Math.exp(-since * 0.24) * Math.cos(since * 0.95) * 12 : 0;
  const inner = Math.max(0, BAND * grow + bounce);
  const punch =
    since >= 0
      ? Math.exp(-since * 0.35) * Math.sin(Math.min(Math.PI, since * 0.9) + 0.0001) * 0.012
      : 0;

  // 3) Card drops in 10f after the frame starts.
  const dropAt = (fr: number) => springAt(fr, entry + 10, { damping: 15, stiffness: 115 });
  const yAt = (fr: number) => mix(660, 0, dropAt(fr));
  const d = dropAt(abs);
  const cardY = yAt(abs);
  const vy = abs >= entry + 10 ? yAt(abs + 0.5) - yAt(abs - 0.5) : 0;
  const tilt = mix(18, 0, d);
  const cardS = mix(0.88, 1, d) + punch;
  const elev = mix(70, 22, Math.min(1, Math.max(0, d)));
  const labelIn = ramp(abs, entry + 6, 14, EASE.snappy);

  const offline = abs >= CUES.offline[0] && abs < CUES.offline[1];
  const offlineIn = ramp(abs, CUES.offline[0], 10, EASE.snappy);

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: color }}>
      {/* Paper stage inside the frame. */}
      <div
        style={{
          position: "absolute",
          inset: inner,
          overflow: "hidden",
          borderRadius: 22,
          background: C.paper,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `radial-gradient(ellipse 70% 40% at 50% 104%, ${alpha(color, 0.12)} 0%, ${alpha(color, 0)} 70%), radial-gradient(ellipse 80% 60% at 50% 0%, rgba(255,255,255,0.55), rgba(255,255,255,0) 70%)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: 22,
            boxShadow: "inset 0 0 0 1px rgba(10,16,40,0.10), inset 0 4px 14px rgba(10,16,40,0.18)",
          }}
        />
      </div>

      {/* Recording card. Positions are in output pixels; the frame inset does not move it. */}
      <SpeedBlur vx={0} vy={vy} amount={0.28} max={14}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            perspective: 2400,
            perspectiveOrigin: "50% 30%",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: CARD.x,
              top: CARD.y,
              width: CARD.w,
              height: CARD.h,
              transform: `translateY(${cardY.toFixed(2)}px) rotateX(${tilt.toFixed(2)}deg) scale(${cardS.toFixed(4)})`,
              transformOrigin: "50% 100%",
              opacity: Math.min(1, Math.max(0, d * 5)),
              borderRadius: 14,
              overflow: "hidden",
              background: C.paper,
              boxShadow: `0 0 0 1px rgba(15,30,60,0.10), ${softShadow(elev, { color: C.shadow, strength: 1.2 })}`,
            }}
          >
            <div
              style={{
                width: 1920,
                height: 1080,
                transform: `scale(${CLIP_SCALE})`,
                transformOrigin: "0 0",
                position: "relative",
              }}
            >
              {APP_SCENES.map((s) => (
                <Sequence
                  key={s.id}
                  from={s.from - APP_STAGE_FROM}
                  durationInFrames={s.dur}
                  layout="none"
                >
                  <Recording segs={s.segs ?? []} />
                </Sequence>
              ))}
              <Sequence from={CUES.freeze - APP_STAGE_FROM} durationInFrames={CUES.freezeLen}>
                <FreezeAnnotate len={CUES.freezeLen} />
              </Sequence>
              <Sequence
                from={CUES.trace - APP_STAGE_FROM}
                durationInFrames={SHOTS.s8.from + SHOTS.s8.dur - CUES.trace}
              >
                <TraceColumn
                  boxUntil={CUES.traceEnd - CUES.trace}
                  underlineAt={CUES.underline - CUES.trace}
                />
              </Sequence>
              <Sequence
                from={CUES.reticle - APP_STAGE_FROM}
                durationInFrames={CUES.reticleEnd - CUES.reticle}
              >
                <ReticleLock />
              </Sequence>
            </div>
          </div>
        </div>
      </SpeedBlur>

      {/* Inner rounded corners of the frame: one board with a hole. */}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <path
          fillRule="evenodd"
          fill={color}
          d={`M0 0H${W}V${H}H0Z M${inner} ${inner + 22}A22 22 0 0 1 ${inner + 22} ${inner}H${W - inner - 22}A22 22 0 0 1 ${W - inner} ${inner + 22}V${H - inner - 22}A22 22 0 0 1 ${W - inner - 22} ${H - inner}H${inner + 22}A22 22 0 0 1 ${inner} ${H - inner - 22}Z`}
        />
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 35%, rgba(0,0,0,0.10) 100%)",
          clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${inner}px ${inner}px,${inner}px calc(100% - ${inner}px),calc(100% - ${inner}px) calc(100% - ${inner}px),calc(100% - ${inner}px) ${inner}px,${inner}px ${inner}px)`,
        }}
      />

      {/* Band labels: where the data is (left), the product (right). Change in the flip frame. */}
      <div
        style={{
          position: "absolute",
          left: 66,
          top: 0,
          height: inner,
          display: "flex",
          alignItems: "center",
          gap: 14,
          fontFamily: FONTS.sans,
          fontWeight: 700,
          fontSize: 30,
          letterSpacing: "0.16em",
          color: "#fff",
          whiteSpace: "nowrap",
          opacity: labelIn,
          transform: `translateY(${((1 - labelIn) * 16).toFixed(2)}px)`,
        }}
      >
        {loc === "online" ? (
          <CloudIcon size={30} color="#fff" />
        ) : (
          <LaptopIcon size={30} color="#fff" />
        )}
        {/* Offline but not yet answered: "online" is crossed out, not claimed. */}
        <span
          style={{
            textDecoration: offline && loc === "online" ? "line-through" : undefined,
            opacity: offline && loc === "online" ? 0.55 : 1,
          }}
        >
          {loc === "online" ? "ONLINE" : "ON THIS DEVICE"}
        </span>
        {offline && (
          <span
            style={{
              marginLeft: 18,
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "5px 14px",
              borderRadius: 999,
              background: "#fff",
              color: C.ink,
              fontFamily: FONTS.mono,
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "0.14em",
              opacity: offlineIn,
              transform: `scale(${mix(0.8, 1, offlineIn).toFixed(3)})`,
            }}
          >
            <span style={{ width: 10, height: 10, borderRadius: 5, background: "#c2412d" }} />
            OFFLINE
          </span>
        )}
      </div>
      <div
        style={{
          position: "absolute",
          right: 66,
          top: 0,
          height: inner,
          display: "flex",
          alignItems: "center",
          gap: 12,
          fontFamily: FONTS.sans,
          fontWeight: 700,
          fontSize: 28,
          color: "#fff",
          whiteSpace: "nowrap",
          opacity: labelIn * 0.92,
          transform: `translateY(${((1 - labelIn) * 16).toFixed(2)}px)`,
        }}
      >
        <LogoMark size={34} ink="#ffffff" accent="#ffffff" />
        Contract Check
      </div>

      {flash > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            opacity: flash,
            background:
              "radial-gradient(ellipse 75% 75% at 50% 50%, rgba(255,255,255,0.3) 40%, rgba(255,255,255,1) 100%)",
          }}
        />
      )}
    </div>
  );
};
