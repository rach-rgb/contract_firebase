// Scene 6 — speed-ramp-freeze · freeze-annotate, adapted from
// demos/rhythm/speed-ramp-freeze/FreezeAnnotateReal.tsx. The recording is held (timeline `hold`
// segment); this layer adds the shutter flash, viewfinder corners, the marker ring around the hidden
// labels and the note. Timings keep the demo's ratios: ring 10f, shaft 6f, head 3f, note by word.
// Coordinates are clip pixels (1920×1080); the parent scales them into the card.
import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { TextReveal, alpha, springAt } from "../lib/Look";
import { EASE, ramp } from "../lib/Polish";
import { C, FONTS } from "../theme";

const MARK = C.cloud; // marker = what goes online

/** Region of the hidden first paragraph ([DATE_1] … [PERSON_2]) in the a6-review clip. */
const CX = 1185;
const CY = 791;
const RX = 452 * 1.1;
const RY = 64 * 1.5;
const SE = 2 / 3;

const ringPath = (() => {
  const n = 140;
  const a0 = -2.3;
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = a0 + u * Math.PI * 2 * 1.08;
    const k = 1 - 0.04 * u;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const px = Math.sign(c) * Math.pow(Math.abs(c), SE) * RX * k;
    const py = Math.sign(s) * Math.pow(Math.abs(s), SE) * RY * k;
    pts.push(`${(CX + px).toFixed(1)} ${(CY + py).toFixed(1)}`);
  }
  return `M ${pts.join(" L ")}`;
})();

// Note in the empty column under the step list, three short lines.
const NOTE_X = 175;
const NOTE_Y = 470;
const NOTE_LH = 66;
const NOTE_LINES = ["At most,", "the online AI", "sees this."];
const NOTE_BOTTOM = NOTE_Y + NOTE_LINES.length * NOTE_LH;

const Corner: React.FC<{ x: number; y: number; sx: 1 | -1; sy: 1 | -1; s: number }> = ({
  x,
  y,
  sx,
  sy,
  s,
}) => (
  <div
    style={{
      position: "absolute",
      left: sx === 1 ? x : x - 64,
      top: sy === 1 ? y : y - 64,
      width: 64,
      height: 64,
      borderLeft: sx === 1 ? `5px solid ${MARK}` : undefined,
      borderRight: sx === -1 ? `5px solid ${MARK}` : undefined,
      borderTop: sy === 1 ? `5px solid ${MARK}` : undefined,
      borderBottom: sy === -1 ? `5px solid ${MARK}` : undefined,
      transform: `translate(${(-sx * (1 - s) * 40).toFixed(1)}px, ${(-sy * (1 - s) * 40).toFixed(1)}px)`,
      opacity: Math.min(1, s * 1.5),
    }}
  />
);

export const FreezeAnnotate: React.FC<{ len: number }> = ({ len }) => {
  const f = useCurrentFrame();
  const roughId = `rough-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const maskId = `focus-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  const flash = 1 - ramp(f, 0, 4, EASE.out);
  const out = ramp(f, len - 14, 8, EASE.exit);
  const corners = springAt(f, 0, { damping: 16, stiffness: 260 }) * (1 - out);
  const focus = ramp(f, 0, 10, EASE.snappy) * (1 - ramp(f, len - 12, 12, EASE.swift));

  const draw = ramp(f, 9, 10, EASE.swift);
  const shaft = ramp(f, 19, 6, EASE.out);
  const head = ramp(f, 25, 3, EASE.out);
  const under = ramp(f, 40, 10, EASE.swift);
  const fade = 1 - ramp(f, len - 14, 8, EASE.out);

  // Arrow: from the note's last line to the left edge of the ring.
  const ax0 = NOTE_X + 270;
  const ay0 = NOTE_BOTTOM - 26;
  const ax1 = CX - RX * 0.98;
  const ay1 = CY + RY * 0.25;
  const qx = ax0 + 90;
  const qy = ay0 - 30;
  const ang = Math.atan2(ay1 - qy, ax1 - qx);
  const wing = (s: number) =>
    `M ${ax1.toFixed(1)} ${ay1.toFixed(1)} L ${(ax1 - Math.cos(ang + s * 0.5) * 30).toFixed(1)} ${(ay1 - Math.sin(ang + s * 0.5) * 30).toFixed(1)}`;

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* Focus: everything outside the ring steps back. */}
      {focus > 0.001 && (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <defs>
            <mask id={maskId}>
              <rect width={1920} height={1080} fill="#fff" />
              <ellipse cx={CX} cy={CY} rx={RX * 1.02} ry={RY * 1.1} fill="#000" />
            </mask>
          </defs>
          <rect
            width={1920}
            height={1080}
            fill={alpha(C.paper, 0.5 * focus)}
            mask={`url(#${maskId})`}
          />
        </svg>
      )}

      {/* Marker ink: ring, arrow, underline. */}
      {fade > 0.001 && f >= 9 && (
        <svg
          width={1920}
          height={1080}
          style={{ position: "absolute", inset: 0, opacity: fade, mixBlendMode: "multiply" }}
        >
          <defs>
            <filter id={roughId}>
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.022"
                numOctaves="2"
                seed="11"
                result="n"
              />
              <feDisplacementMap in="SourceGraphic" in2="n" scale="6" />
            </filter>
          </defs>
          <g
            filter={`url(#${roughId})`}
            fill="none"
            stroke={MARK}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.92}
          >
            <path
              d={ringPath}
              strokeWidth={11}
              pathLength={1}
              strokeDasharray="1 1"
              strokeDashoffset={1 - draw}
              transform={`rotate(-2 ${CX} ${CY})`}
            />
            {shaft > 0 && (
              <path
                d={`M ${ax0} ${ay0} Q ${qx} ${qy} ${ax1} ${ay1}`}
                strokeWidth={8}
                pathLength={1}
                strokeDasharray="1 1"
                strokeDashoffset={1 - shaft}
              />
            )}
            {head > 0 && (
              <>
                <path
                  d={wing(1)}
                  strokeWidth={8}
                  pathLength={1}
                  strokeDasharray="1 1"
                  strokeDashoffset={1 - head}
                />
                <path
                  d={wing(-1)}
                  strokeWidth={8}
                  pathLength={1}
                  strokeDasharray="1 1"
                  strokeDashoffset={1 - head}
                />
              </>
            )}
            {under > 0 && (
              <path
                d={`M ${NOTE_X + 4} ${NOTE_BOTTOM + 12} C ${NOTE_X + 70} ${NOTE_BOTTOM + 6} ${NOTE_X + 160} ${NOTE_BOTTOM + 12} ${NOTE_X + 240} ${NOTE_BOTTOM + 4}`}
                strokeWidth={8}
                pathLength={1}
                strokeDasharray="1 1"
                strokeDashoffset={1 - under}
              />
            )}
          </g>
        </svg>
      )}

      {/* Note, in the empty column under the step list. */}
      {fade > 0.001 && f >= 21 && (
        <div
          style={{
            position: "absolute",
            left: NOTE_X,
            top: NOTE_Y,
            width: 420,
            opacity: fade,
            transform: "rotate(-2deg)",
            transformOrigin: "0% 100%",
            fontFamily: FONTS.sans,
            fontSize: 60,
            fontWeight: 700,
            lineHeight: 1.08,
            letterSpacing: "-0.02em",
            color: MARK,
          }}
        >
          {NOTE_LINES.map((line, i) => (
            <div key={line} style={{ height: NOTE_LH, whiteSpace: "nowrap" }}>
              <TextReveal
                text={line}
                by="word"
                variant="rise"
                start={21 + i * 5}
                each={12}
                gap={2}
              />
            </div>
          ))}
        </div>
      )}

      {/* PAUSED pill. */}
      {corners > 0.001 && (
        <div
          style={{
            position: "absolute",
            left: NOTE_X,
            top: NOTE_Y - 76,
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "10px 18px",
            borderRadius: 12,
            background: MARK,
            color: "#fff",
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 24,
            letterSpacing: "0.12em",
            opacity: corners,
          }}
        >
          <span style={{ display: "flex", gap: 5 }}>
            <span style={{ width: 6, height: 20, background: "#fff", borderRadius: 1 }} />
            <span style={{ width: 6, height: 20, background: "#fff", borderRadius: 1 }} />
          </span>
          PAUSED
        </div>
      )}

      {/* Viewfinder corners. */}
      {corners > 0.001 && (
        <>
          <Corner x={28} y={28} sx={1} sy={1} s={corners} />
          <Corner x={1892} y={28} sx={-1} sy={1} s={corners} />
          <Corner x={28} y={1052} sx={1} sy={-1} s={corners} />
          <Corner x={1892} y={1052} sx={-1} sy={-1} s={corners} />
        </>
      )}

      {/* Shutter flash. */}
      {flash > 0.001 && <AbsoluteFill style={{ background: "#ffffff", opacity: 0.7 * flash }} />}
    </AbsoluteFill>
  );
};
