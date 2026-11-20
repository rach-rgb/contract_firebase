// Scene 2 — glow-flyline-moves · flyline-arc, adapted from demos/effects/glow-flyline-moves/FlylineArc.tsx
// for a light stage: instead of glow, each line is a white core on a dark ink underlay, bright head /
// dim tail, head + comet only while growing (22f out-cubic), then a resting node. The target panel
// pulses on arrival. Three arcs in turn: clause topics → online, "check a clause?" → device,
// YES / NO → online. Earlier arcs step back when the next one starts.
import React, { useId } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { alpha, springAt } from "../lib/Look";
import { EASE, ramp, softShadow } from "../lib/Polish";
import { CloudIcon, LaptopIcon } from "../components/Icons";
import { C, FONTS } from "../theme";

type Pt = { x: number; y: number };
const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
};
const N = 100;
const GROW = 22;
const clampX = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };

const PANEL_W = 600;
const PANEL_H = 430;
const PANEL_Y = 250;
type Rect = { x: number; y: number; w: number; h: number; color: string };
const DEV: Rect = { x: 160, y: PANEL_Y, w: PANEL_W, h: PANEL_H, color: C.device };
const ONL: Rect = { x: 1160, y: PANEL_Y, w: PANEL_W, h: PANEL_H, color: C.cloud };

type Arc = {
  start: number;
  label: string;
  to: "device" | "online";
  p0: Pt;
  p1: Pt;
  p2: Pt;
  p3: Pt;
};
const ARCS: Arc[] = [
  {
    start: 40,
    label: "clause topics",
    to: "online",
    p0: { x: 760, y: 360 },
    p1: { x: 880, y: 170 },
    p2: { x: 1040, y: 170 },
    p3: { x: 1160, y: 360 },
  },
  {
    start: 200,
    label: "check a clause?",
    to: "device",
    p0: { x: 1160, y: 560 },
    p1: { x: 1040, y: 760 },
    p2: { x: 880, y: 760 },
    p3: { x: 760, y: 560 },
  },
  {
    start: 320,
    label: "YES / NO",
    to: "online",
    p0: { x: 760, y: 470 },
    p1: { x: 880, y: 420 },
    p2: { x: 1040, y: 420 },
    p3: { x: 1160, y: 470 },
  },
];

const Flyline: React.FC<{ frame: number; arc: Arc; dim: number; haloId: string }> = ({
  frame,
  arc,
  dim,
  haloId,
}) => {
  const { start, p0, p1, p2, p3 } = arc;
  if (frame < start) return null;
  const e = interpolate(frame, [start, start + GROW], [0, 1], {
    easing: Easing.out(Easing.cubic),
    ...clampX,
  });
  const growing = frame < start + GROW;
  const settle = interpolate(frame, [start + GROW, start + GROW + 10], [0, 1], {
    easing: Easing.out(Easing.quad),
    ...clampX,
  });
  const anchor = interpolate(frame, [start, start + 6], [0, 1], {
    easing: Easing.out(Easing.cubic),
    ...clampX,
  });
  const pts: Pt[] = [];
  const nDrawn = Math.max(2, Math.ceil(e * N) + 1);
  for (let i = 0; i < nDrawn; i++) pts.push(bez(p0, p1, p2, p3, Math.min(i / N, e)));
  const head = bez(p0, p1, p2, p3, e);
  pts[pts.length - 1] = head;
  const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const tSeg = Math.min(i / N, e) / Math.max(e, 0.001);
    const grad = 0.3 + 0.7 * tSeg * tSeg;
    const op = grad + (1 - grad) * settle;
    segs.push(
      <line
        key={i}
        x1={pts[i].x}
        y1={pts[i].y}
        x2={pts[i + 1].x}
        y2={pts[i + 1].y}
        stroke="#ffffff"
        strokeWidth={3.5}
        strokeLinecap="butt"
        strokeOpacity={op}
      />,
    );
  }
  const comet = pts
    .slice(Math.max(0, pts.length - 9))
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  const tint = arc.to === "online" ? C.cloud : C.device;
  return (
    <g opacity={1 - 0.65 * dim}>
      <circle cx={p0.x} cy={p0.y} r={10 * anchor} fill={alpha(C.ink, 0.15)} />
      <circle cx={p0.x} cy={p0.y} r={5 * anchor} fill={C.ink} />
      {/* Dark underlay instead of glow: reads on paper. */}
      <polyline
        points={poly}
        fill="none"
        stroke={C.ink}
        strokeWidth={10}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={0.88}
      />
      <polyline
        points={poly}
        fill="none"
        stroke={tint}
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={0.55}
      />
      {segs}
      {growing && (
        <g>
          <polyline
            points={comet}
            fill="none"
            stroke="#ffffff"
            strokeWidth={6}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.7}
          />
          <circle cx={head.x} cy={head.y} r={34} fill={`url(#${haloId})`} />
          <circle cx={head.x} cy={head.y} r={8} fill={C.ink} />
          <circle cx={head.x} cy={head.y} r={4} fill="#ffffff" />
        </g>
      )}
      {!growing && (
        <g>
          <circle cx={p3.x} cy={p3.y} r={12} fill={alpha(tint, 0.25)} />
          <circle cx={p3.x} cy={p3.y} r={6} fill={tint} />
        </g>
      )}
    </g>
  );
};

const Chip: React.FC<{ frame: number; arc: Arc; dim: number }> = ({ frame, arc, dim }) => {
  const at = arc.start + GROW - 4;
  if (frame < at) return null;
  const s = springAt(frame, at, { damping: 13, stiffness: 240 });
  const mid = bez(arc.p0, arc.p1, arc.p2, arc.p3, 0.5);
  const tint = arc.to === "online" ? C.cloud : C.device;
  return (
    <div
      style={{
        position: "absolute",
        left: mid.x,
        top: mid.y,
        transform: `translate(-50%, -50%) scale(${s.toFixed(4)})`,
        opacity: 1 - 0.55 * dim,
        padding: "10px 20px",
        borderRadius: 999,
        background: tint,
        color: "#fff",
        fontFamily: FONTS.mono,
        fontWeight: 700,
        fontSize: 30,
        whiteSpace: "nowrap",
        boxShadow: `0 10px 24px -10px ${alpha(C.shadow, 0.6)}`,
      }}
    >
      {arc.label}
    </div>
  );
};

const Pulse: React.FC<{ frame: number; at: number; rect: Rect }> = ({ frame, at, rect }) => {
  if (frame < at) return null;
  const amp =
    frame <= at + 6
      ? interpolate(frame, [at, at + 6], [0, 1], { easing: Easing.out(Easing.cubic), ...clampX })
      : interpolate(frame, [at + 6, at + 18], [1, 0.25], {
          easing: Easing.out(Easing.quad),
          ...clampX,
        });
  return (
    <div
      style={{
        position: "absolute",
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        borderRadius: 24,
        boxShadow: `0 0 0 ${(2 + 4 * amp).toFixed(2)}px ${alpha(rect.color, 0.85 * amp)}`,
        pointerEvents: "none",
      }}
    />
  );
};

const Panel: React.FC<{ rect: Rect; frame: number; delay: number; device: boolean }> = ({
  rect,
  frame,
  delay,
  device,
}) => {
  const t = ramp(frame, delay, 18, EASE.out);
  const color = rect.color;
  return (
    <div
      style={{
        position: "absolute",
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        borderRadius: 24,
        background: C.sheet,
        boxShadow: `inset 0 6px 0 ${color}, 0 0 0 1px ${alpha(C.ink, 0.08)}, ${softShadow(20, { color: C.shadow, strength: 0.9 })}`,
        opacity: t,
        transform: `translateY(${((1 - t) * 30).toFixed(2)}px)`,
        padding: "48px 48px",
        boxSizing: "border-box",
        fontFamily: FONTS.sans,
        color: C.ink,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          color,
          fontWeight: 700,
          fontSize: 26,
          letterSpacing: "0.14em",
        }}
      >
        {device ? <LaptopIcon size={32} color={color} /> : <CloudIcon size={32} color={color} />}
        {device ? "ON THIS DEVICE" : "ONLINE"}
      </div>
      <div
        style={{
          marginTop: 26,
          fontFamily: FONTS.serif,
          fontWeight: 600,
          fontSize: 60,
          lineHeight: 1.05,
        }}
      >
        {device ? "Private analysis" : "The online AI"}
      </div>
      <div style={{ marginTop: 10, fontFamily: FONTS.mono, fontSize: 28, color: C.muted }}>
        {device ? "Gemini Nano" : "Gemini"}
      </div>
      <div style={{ marginTop: 34, display: "grid", gap: 12, fontSize: 30, color: C.ink }}>
        {(device
          ? ["Hides names, numbers, amounts", "Answers yes/no checks"]
          : ["Reads clause topics", "Asks this device for details"]
        ).map((s) => (
          <div key={s} style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: color }} />
            {s}
          </div>
        ))}
      </div>
    </div>
  );
};

export const S2Hybrid: React.FC = () => {
  const frame = useCurrentFrame();
  const haloId = `head-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const head = ramp(frame, 8, 18, EASE.out);
  const foot = ramp(frame, 20, 18, EASE.out);
  const dimOf = (i: number) =>
    i + 1 < ARCS.length ? ramp(frame, ARCS[i + 1].start, 12, EASE.out) : 0;
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse 60% 50% at 50% 0%, rgba(255,255,255,0.7), rgba(255,255,255,0) 70%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 120,
          textAlign: "center",
          fontFamily: FONTS.mono,
          fontWeight: 500,
          fontSize: 30,
          letterSpacing: "0.08em",
          color: C.ink,
          opacity: head,
          transform: `translateY(${((1 - head) * 12).toFixed(2)}px)`,
        }}
      >
        Firebase AI Logic · Hybrid inference
      </div>
      <Panel rect={DEV} frame={frame} delay={0} device />
      <Panel rect={ONL} frame={frame} delay={6} device={false} />
      {ARCS.map((a) => (
        <Pulse
          key={a.start}
          frame={frame}
          at={a.start + GROW}
          rect={a.to === "online" ? ONL : DEV}
        />
      ))}
      <svg
        width={1920}
        height={1080}
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        <defs>
          <radialGradient id={haloId}>
            <stop offset="0%" stopColor="rgba(255,255,255,0.9)" />
            <stop offset="45%" stopColor="rgba(255,255,255,0.35)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
        </defs>
        {ARCS.map((a, i) => (
          <Flyline key={a.start} frame={frame} arc={a} dim={dimOf(i)} haloId={haloId} />
        ))}
      </svg>
      {ARCS.map((a, i) => (
        <Chip key={a.start} frame={frame} arc={a} dim={dimOf(i)} />
      ))}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 790,
          textAlign: "center",
          fontFamily: FONTS.sans,
          fontWeight: 600,
          fontSize: 28,
          letterSpacing: "0.16em",
          color: C.muted,
          opacity: foot,
        }}
      >
        RUNS IN CHROME
      </div>
    </AbsoluteFill>
  );
};
