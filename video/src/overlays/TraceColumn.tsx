// Scene 8 — draw-svg-trace, adapted from demos/ui-entrance/draw-svg-trace/DrawSvgTrace.tsx.
// An ink pen runs once around the "Checked" column (40f in-out), closes with a 2f darken + thicken,
// then the outline settles. The short variant underlines the privacy summary value (18f out-cubic).
// Coordinates are a8-result clip pixels (1920×1080).
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { alpha } from "../lib/Look";
import { EASE, ramp } from "../lib/Polish";
import { C } from "../theme";

/** "Checked" column of the Clauses reviewed table (held frame 320). */
const BOX = { x: 1516, y: 304, w: 214, h: 766, r: 16 };
/** Under the first line of "Clause topics and 3 yes/no answers…" in the privacy summary. */
const UL = { x: 1212, y: 813, w: 456 };
const UL_PATH = "M4,14 C70,6 150,18 230,9 S290,10 300,8";
const PEN = 0.04;
const INK = C.ink;

const rrPoint = (
  u: number,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): [number, number] => {
  const sx = w - 2 * r;
  const sy = h - 2 * r;
  const arc = (Math.PI * r) / 2;
  const total = 2 * sx + 2 * sy + 4 * arc;
  let s = (((u % 1) + 1) % 1) * total;
  const segs: Array<[number, (k: number) => [number, number]]> = [
    [sx, (k) => [x + r + k * sx, y]],
    [
      arc,
      (k) => [x + w - r + r * Math.sin((k * Math.PI) / 2), y + r - r * Math.cos((k * Math.PI) / 2)],
    ],
    [sy, (k) => [x + w, y + r + k * sy]],
    [
      arc,
      (k) => [
        x + w - r + r * Math.cos((k * Math.PI) / 2),
        y + h - r + r * Math.sin((k * Math.PI) / 2),
      ],
    ],
    [sx, (k) => [x + w - r - k * sx, y + h]],
    [
      arc,
      (k) => [x + r - r * Math.sin((k * Math.PI) / 2), y + h - r + r * Math.cos((k * Math.PI) / 2)],
    ],
    [sy, (k) => [x, y + h - r - k * sy]],
    [
      arc,
      (k) => [x + r - r * Math.cos((k * Math.PI) / 2), y + r - r * Math.sin((k * Math.PI) / 2)],
    ],
  ];
  for (const [len, fn] of segs) {
    if (s <= len) return fn(len > 0 ? s / len : 0);
    s -= len;
  }
  return [x + r, y];
};

/** `boxUntil`: the recording is held until then; the outline fades before the page scrolls on. */
export const TraceColumn: React.FC<{ boxUntil: number; underlineAt: number }> = ({
  boxUntil,
  underlineAt,
}) => {
  const f = useCurrentFrame();
  const boxOp = 1 - ramp(f, boxUntil - 6, 6, EASE.out);
  const clamp = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
  const p = interpolate(f, [0, 40], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const flash = f < 42 ? ramp(f, 40, 2, EASE.linear) : 1 - ramp(f, 42, 6, EASE.out);
  const strokeW = 6 + flash * 5;
  const settle = ramp(f, 46, 10, EASE.out);
  const penOp = interpolate(p, [0, 0.02, 0.97, 0.995], [0, 1, 1, 0], clamp);
  const [nx, ny] = rrPoint(p, 0, 0, BOX.w, BOX.h, BOX.r);

  const up = interpolate(f, [underlineAt, underlineAt + 18], [0, 1], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const upenOp = interpolate(up, [0, 0.04, 0.92, 0.99], [0, 1, 1, 0], clamp);

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <svg
        width={BOX.w}
        height={BOX.h}
        style={{
          position: "absolute",
          left: BOX.x,
          top: BOX.y,
          overflow: "visible",
          opacity: boxOp,
        }}
      >
        <rect
          x={0}
          y={0}
          width={BOX.w}
          height={BOX.h}
          rx={BOX.r}
          fill={alpha(C.ink, 0.035 * settle)}
          stroke={flash > 0.5 ? "#000" : INK}
          strokeWidth={strokeW - 2 * settle}
          strokeOpacity={1 - 0.25 * settle}
          pathLength={1}
          strokeDasharray="1"
          strokeDashoffset={1 - p}
          strokeLinecap="round"
        />
        {penOp > 0 &&
          [
            { len: PEN, w: 6.4 },
            { len: PEN * 0.6, w: 8 },
            { len: PEN * 0.28, w: 9.6 },
          ].map(({ len, w }, k) => (
            <rect
              key={k}
              x={0}
              y={0}
              width={BOX.w}
              height={BOX.h}
              rx={BOX.r}
              fill="none"
              stroke={INK}
              strokeWidth={w}
              opacity={penOp}
              pathLength={1}
              strokeDasharray={`${len} ${1 - len}`}
              strokeDashoffset={len - p}
              strokeLinecap="round"
            />
          ))}
        {penOp > 0 && (
          <g opacity={penOp}>
            <circle cx={nx + 1.5} cy={ny + 4} r={10} fill={alpha(C.shadow, 0.16)} />
            <circle cx={nx} cy={ny} r={7.5} fill={INK} />
            <circle cx={nx - 2.2} cy={ny - 2.4} r={2} fill="rgba(255,255,255,0.4)" />
          </g>
        )}
      </svg>

      {up > 0.001 && (
        <svg
          width={UL.w}
          height={24}
          viewBox="0 0 300 24"
          preserveAspectRatio="none"
          style={{ position: "absolute", left: UL.x, top: UL.y, overflow: "visible" }}
        >
          <path
            d={UL_PATH}
            fill="none"
            stroke={C.cloud}
            strokeWidth={8}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="1"
            strokeDashoffset={1 - up}
            opacity={0.92}
          />
          {upenOp > 0 && (
            <path
              d={UL_PATH}
              fill="none"
              stroke={C.cloud}
              strokeWidth={11}
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray={`${0.06} ${0.94}`}
              strokeDashoffset={0.06 - up}
              opacity={upenOp}
            />
          )}
        </svg>
      )}
    </AbsoluteFill>
  );
};
