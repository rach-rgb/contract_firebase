// Scene 1 — scanline-annotate-focus, adapted from
// demos/effects/scanline-annotate-focus/ScanlineAnnotateFocus.tsx.
// A machine line sweeps a fictional NDA at constant speed (74f, no easing). Each sensitive value is
// bracketed the frame the line passes its bottom edge (spring damping 15, ≥4f apart), tinted teal,
// and named in the margin 5f later with the label it will be replaced by. Machine colour is ink;
// content emphasis is teal. Text is monospace so every bbox is computed from column numbers.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { alpha, springAt } from "../lib/Look";
import { EASE, ramp, softShadow } from "../lib/Polish";
import { C, FONTS } from "../theme";
import { SHOTS } from "../timeline";

const MACHINE = C.ink;
const DUR = SHOTS.s1.dur;

// Sheet (frame pixels)
const WX = 300;
const WY = 168;
const WW = 940;
const WH = 690;

// Monospace text grid (sheet pixels)
const FS = 28;
const CW = FS * 0.6;
const LH = 48;
const TX = 64;
const TY = 104;

const SCAN0 = 6;
const SCAN1 = 80;
const Y0 = -20;
const Y1 = WH + 20;
const scanY = (f: number) =>
  Y0 + (Y1 - Y0) * Math.min(1, Math.max(0, (f - SCAN0) / (SCAN1 - SCAN0)));
const frameAtY = (y: number) => SCAN0 + ((y - Y0) / (Y1 - Y0)) * (SCAN1 - SCAN0);

/** Lines of samples/sample-nda (the app's built-in sample). null = blank line. */
const LINES: (string | null)[] = [
  "This Agreement is made on March 4, 2026 between",
  'Hanbit Robotics Co., Ltd. (the "Discloser") and',
  'Northwind Analytics Inc. (the "Recipient").',
  "Notices go to Jiwoo Han.",
  null,
  "For each breach, the Recipient shall pay",
  "liquidated damages of KRW 300,000,000,",
  "remitted to account 110-482-559013.",
  null,
  "The Recipient shall keep Confidential",
  "Information in strict confidence and use it",
];
const GHOST_FROM = 9;

type Target = {
  key: string;
  line: number;
  col: number;
  len: number;
  head: string;
  detail: string;
  ft: number;
};
const TARGETS: Target[] = (() => {
  const ts: Target[] = [
    { key: "p1", line: 1, col: 0, len: 25, head: "PARTY", detail: "[PARTY_1]", ft: 0 },
    { key: "p2", line: 2, col: 0, len: 24, head: "PARTY", detail: "[PARTY_2]", ft: 0 },
    { key: "person", line: 3, col: 14, len: 9, head: "PERSON", detail: "[PERSON_1]", ft: 0 },
    { key: "amount", line: 6, col: 22, len: 15, head: "AMOUNT", detail: "[AMOUNT_1]", ft: 0 },
    { key: "account", line: 7, col: 20, len: 14, head: "ACCOUNT", detail: "[ACCOUNT_1]", ft: 0 },
  ];
  let prev = -99;
  for (const t of ts) {
    const b = box(t);
    t.ft = Math.max(frameAtY(b.y + b.h), prev + 4);
    prev = t.ft;
  }
  return ts;
})();
const LAST_FIRE = Math.max(...TARGETS.map((t) => t.ft));

function box(t: Pick<Target, "line" | "col" | "len">) {
  return { x: TX + t.col * CW - 6, y: TY + t.line * LH - 6, w: t.len * CW + 12, h: FS + 18 };
}

const Sheet: React.FC<{ frame: number }> = ({ frame }) => (
  <div style={{ position: "absolute", inset: 0, background: C.sheet }}>
    <div
      style={{
        position: "absolute",
        left: TX,
        top: 44,
        fontFamily: FONTS.sans,
        fontWeight: 600,
        fontSize: 20,
        letterSpacing: "0.14em",
        color: C.muted,
      }}
    >
      MUTUAL NON-DISCLOSURE AGREEMENT
    </div>
    {LINES.map((ln, i) =>
      ln === null ? null : (
        <div
          key={i}
          style={{
            position: "absolute",
            left: TX,
            top: TY + i * LH,
            fontFamily: FONTS.mono,
            fontWeight: 500,
            fontSize: FS,
            lineHeight: `${FS + 6}px`,
            whiteSpace: "pre",
            color: i >= GHOST_FROM ? alpha(C.muted, 0.55) : C.ink,
          }}
        >
          {ln}
        </div>
      ),
    )}
    {/* Teal tint on each value once it is found (content emphasis, not machine colour). */}
    {TARGETS.map((t) => {
      const on = ramp(frame, t.ft + 2, 6, EASE.out);
      if (on <= 0) return null;
      const b = box(t);
      return (
        <div
          key={t.key}
          style={{
            position: "absolute",
            left: b.x,
            top: b.y,
            width: b.w,
            height: b.h,
            borderRadius: 4,
            background: alpha(C.device, 0.16 * on),
            borderBottom: `3px solid ${alpha(C.device, on)}`,
          }}
        />
      );
    })}
  </div>
);

const Bracket: React.FC<{ t: Target; frame: number }> = ({ t, frame }) => {
  const f = frame - t.ft;
  if (f < 0) return null;
  const b = box(t);
  const s = springAt(frame, t.ft, { damping: 15, stiffness: 210 });
  const pad = 76 * (1 - s);
  const op = Math.min(1, f / 3);
  const arm = 30 - 12 * ramp(frame, t.ft + 3, 12, EASE.out);
  const x = b.x - pad;
  const y = b.y - pad;
  const w = b.w + pad * 2;
  const h = b.h + pad * 2;
  const d = [
    `M${x} ${y + arm}V${y}H${x + arm}`,
    `M${x + w - arm} ${y}H${x + w}V${y + arm}`,
    `M${x + w} ${y + h - arm}V${y + h}H${x + w - arm}`,
    `M${x + arm} ${y + h}H${x}V${y + h - arm}`,
  ].join("");
  return (
    <svg
      width={WW}
      height={WH}
      style={{ position: "absolute", left: 0, top: 0, overflow: "visible", opacity: op }}
    >
      <path
        d={d}
        fill="none"
        stroke={MACHINE}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

const TAG_H = 42;
const TAG_FS = 26;
const TAG_CW = 0.6 * TAG_FS;

const Label: React.FC<{ t: Target; frame: number }> = ({ t, frame }) => {
  const s0 = t.ft + 5;
  if (frame < s0) return null;
  const b = box(t);
  const rise = ramp(frame, s0, 12, EASE.out);
  const pop = ramp(frame, s0, 4, EASE.out);
  const full = `${t.head} → ${t.detail}`;
  const typedF = Math.min(full.length, (frame - s0) * 2.2 + 1);
  const typed = Math.floor(typedF);
  const wNow = Math.min(full.length * TAG_CW + 34, typedF * TAG_CW + 34);
  const head = full.slice(0, Math.min(typed, t.head.length));
  const rest = typed > t.head.length ? full.slice(t.head.length, typed) : "";
  // Labels sit in the right margin, outside the sheet, with a leader to the value.
  const lx = WW + 34;
  const ly = b.y + (b.h - TAG_H) / 2;
  const lead = ramp(frame, s0, 6, EASE.out);
  // Leader starts after the end of the sentence so it never strikes through text.
  const lineEnd = TX + (LINES[t.line] ?? "").length * CW + 14;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: lineEnd,
          top: b.y + b.h / 2 - 1,
          width: Math.max(0, lx - 8 - lineEnd) * lead,
          height: 2,
          background: alpha(MACHINE, 0.35),
        }}
      />
      <div
        style={{
          position: "absolute",
          left: lx,
          top: ly,
          width: wNow,
          height: TAG_H,
          borderRadius: 10,
          background: MACHINE,
          boxShadow: `0 10px 22px -10px ${alpha(C.shadow, 0.55)}, inset 0 1px 0 rgba(255,255,255,0.18)`,
          opacity: pop,
          overflow: "hidden",
          transform: `translateY(${((1 - rise) * 8).toFixed(2)}px)`,
          display: "flex",
          alignItems: "center",
          paddingLeft: 17,
          boxSizing: "border-box",
          fontFamily: FONTS.mono,
          fontSize: TAG_FS,
          whiteSpace: "pre",
          color: "#fff",
        }}
      >
        <span style={{ fontWeight: 700 }}>{head}</span>
        <span style={{ color: "#9fd8d2", fontWeight: 500 }}>{rest}</span>
        {typed < full.length && (
          <span
            style={{
              display: "inline-block",
              width: 12,
              height: 24,
              marginLeft: 2,
              background: "rgba(255,255,255,0.85)",
            }}
          />
        )}
      </div>
    </>
  );
};

export const S1Scan: React.FC = () => {
  const frame = useCurrentFrame();
  const ly = scanY(frame);
  const lineOn = ramp(frame, SCAN0 - 4, 5, EASE.out) * (1 - ramp(frame, SCAN1, 8, EASE.exit));
  const fired = TARGETS.filter((t) => frame >= t.ft).length;
  const done = ramp(frame, LAST_FIRE + 8, 8, EASE.out);
  const push = 1 + 0.035 * ramp(frame, 0, DUR, EASE.swift);
  const statusIn = ramp(frame, 0, 10, EASE.out);
  const scanProg = Math.min(1, Math.max(0, (frame - SCAN0) / (SCAN1 - SCAN0)));

  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse 70% 60% at 35% 10%, rgba(255,255,255,0.7), rgba(255,255,255,0) 70%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${push.toFixed(5)})`,
          transformOrigin: "50% 50%",
        }}
      >
        {/* Status line */}
        <div
          style={{
            position: "absolute",
            left: WX,
            top: 92,
            width: 1320,
            height: 48,
            opacity: statusIn,
            fontFamily: FONTS.mono,
            fontWeight: 500,
            fontSize: 28,
            color: C.ink,
            display: "flex",
            alignItems: "center",
          }}
        >
          <div
            style={{
              width: 14,
              height: 14,
              borderRadius: 7,
              marginRight: 16,
              background:
                done > 0.5
                  ? C.device
                  : alpha(MACHINE, 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(frame / 3))),
              boxShadow: `0 0 0 6px ${alpha(done > 0.5 ? C.device : MACHINE, 0.12)}`,
            }}
          />
          <span
            style={{
              fontWeight: 700,
              letterSpacing: "0.06em",
              color: done > 0.5 ? C.device : C.ink,
            }}
          >
            {done > 0.5 ? "FOUND" : "READING"}
          </span>
          <span style={{ color: C.muted, marginLeft: 18 }}>sample-nda.txt</span>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 20 }}>
            <div
              style={{
                width: 220,
                height: 6,
                borderRadius: 3,
                background: alpha(C.ink, 0.1),
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${(scanProg * 100).toFixed(2)}%`,
                  height: "100%",
                  background: MACHINE,
                  borderRadius: 3,
                }}
              />
            </div>
            <span style={{ fontVariantNumeric: "tabular-nums", letterSpacing: "0.04em" }}>
              <span style={{ color: C.muted }}>SENSITIVE </span>
              <span style={{ color: fired === TARGETS.length ? C.device : C.ink, fontWeight: 700 }}>
                {String(fired).padStart(2, "0")}
              </span>
              <span style={{ color: C.muted }}> / {String(TARGETS.length).padStart(2, "0")}</span>
            </span>
          </div>
        </div>

        {/* Sheet + read wash, clipped to the sheet */}
        <div
          style={{
            position: "absolute",
            left: WX,
            top: WY,
            width: WW,
            height: WH,
            borderRadius: 14,
            overflow: "hidden",
            boxShadow: `${softShadow(26, { color: C.shadow, strength: 1 })}, 0 0 0 1px ${alpha(C.ink, 0.08)}`,
          }}
        >
          <Sheet frame={frame} />
          {lineOn > 0.01 && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  width: WW,
                  top: ly - 140,
                  height: 140,
                  opacity: lineOn,
                  background: `linear-gradient(180deg, ${alpha(MACHINE, 0)} 0%, ${alpha(MACHINE, 0.04)} 60%, ${alpha(MACHINE, 0.1)} 100%)`,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  width: WW,
                  top: ly - 90,
                  height: 90,
                  opacity: lineOn * 0.8,
                  backgroundImage: `radial-gradient(circle, ${alpha(MACHINE, 0.45)} 1.3px, transparent 1.9px)`,
                  backgroundSize: "18px 18px",
                  WebkitMaskImage: "linear-gradient(180deg, transparent, #000)",
                  maskImage: "linear-gradient(180deg, transparent, #000)",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  width: WW,
                  top: ly - 1.5,
                  height: 3,
                  opacity: lineOn,
                  background: MACHINE,
                  boxShadow: `0 0 10px ${alpha(MACHINE, 0.35)}`,
                }}
              />
            </>
          )}
        </div>

        {/* Side cursors following the line; left one reads Y. */}
        {lineOn > 0.01 && (
          <div style={{ opacity: lineOn }}>
            <svg
              width={22}
              height={26}
              viewBox="0 0 22 26"
              style={{ position: "absolute", left: WX - 30, top: WY + ly - 13 }}
            >
              <path d="M2 2 L20 13 L2 24 Z" fill={MACHINE} />
            </svg>
            <div
              style={{
                position: "absolute",
                left: WX - 150,
                top: WY + ly - 14,
                width: 112,
                textAlign: "right",
                fontFamily: FONTS.mono,
                fontWeight: 500,
                fontSize: 22,
                color: MACHINE,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              Y {String(Math.max(0, Math.round(ly))).padStart(4, "0")}
            </div>
          </div>
        )}

        {/* Brackets and margin labels (sheet coordinates, unclipped). */}
        <div style={{ position: "absolute", left: WX, top: WY, width: WW, height: WH }}>
          {TARGETS.map((t) => (
            <Bracket key={t.key} t={t} frame={frame} />
          ))}
          {TARGETS.map((t) => (
            <Label key={t.key} t={t} frame={frame} />
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
