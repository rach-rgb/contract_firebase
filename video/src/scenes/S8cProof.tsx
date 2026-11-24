// Scene 8c — proof on real public contracts. Bookends scene 1: the same machine scan line, now
// sweeping a grid of 1,117 dots (one per contract), then a three-row ledger of before → after counts.
// Every number comes from eval/results/*.json (see docs/evaluate.md). Counts only: no contract text.
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha } from "../lib/Look";
import { EASE, mix, ramp } from "../lib/Polish";
import { C, FONTS } from "../theme";

const CONTRACTS = 1117;
const COLS = 40;
const ROWS = Math.ceil(CONTRACTS / COLS);
const PITCH = 17;
const DOT = 9;
const GRID = { x: 170, y: 330 };
const SCAN0 = 6;
const SCAN1 = 62;

type Row = {
  label: string;
  before: string;
  after: string;
  /** Share of the bar (0–1) for before and after; omit for plain counts. */
  bars?: [number, number];
  at: number;
};
const LEDGER: Row[] = [
  { label: "Normal contracts wrongly stopped", before: "78", after: "0", at: 180 },
  { label: "NDAs wrongly blocked", before: "8", after: "0", at: 218 },
  {
    label: "Party names left in the text",
    before: "78%",
    after: "1%",
    bars: [0.781, 0.01],
    at: 315,
  },
];
const LEDGER_X = 1000;
const LEDGER_Y = 250;
const ROW_H = 168;
const BAR_W = 560;
const SOURCE = "ContractNLI 607 NDAs · CUAD 510 contracts · CC BY 4.0";
const SOURCE_NOTE = "Counts only. No contract text is shown.";
const SOURCE_AT = 380;

export const S8cProof: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames: duration } = useVideoConfig();
  const fadeOut = 1 - ramp(frame, duration - 8, 8, EASE.exit);
  const scan = Math.min(1, Math.max(0, (frame - SCAN0) / (SCAN1 - SCAN0)));
  const counted = Math.round(CONTRACTS * scan);
  const done = ramp(frame, SCAN1, 8, EASE.out);
  const head = ramp(frame, 0, 10, EASE.out);
  const gridH = ROWS * PITCH;
  const lineY = mix(-10, gridH + 10, scan);
  const lineOn = ramp(frame, SCAN0 - 4, 5, EASE.out) * (1 - ramp(frame, SCAN1, 8, EASE.exit));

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
      <div style={{ position: "absolute", inset: 0, opacity: fadeOut }}>
        {/* Counter */}
        <div style={{ position: "absolute", left: GRID.x, top: 120, opacity: head }}>
          <div
            style={{
              fontFamily: FONTS.mono,
              fontWeight: 700,
              fontSize: 112,
              lineHeight: 1,
              color: done > 0.5 ? C.device : C.ink,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {counted.toLocaleString("en-US")}
          </div>
          <div
            style={{
              fontFamily: FONTS.mono,
              fontWeight: 500,
              fontSize: 26,
              letterSpacing: "0.14em",
              color: C.muted,
              marginTop: 14,
            }}
          >
            REAL PUBLIC CONTRACTS
          </div>
        </div>

        {/* Dot grid, lit by the scan line */}
        <div style={{ position: "absolute", left: GRID.x, top: GRID.y, width: COLS * PITCH }}>
          {Array.from({ length: CONTRACTS }, (_, i) => {
            const r = Math.floor(i / COLS);
            const litAt = SCAN0 + (r / ROWS) * (SCAN1 - SCAN0);
            const on = ramp(frame, litAt, 6, EASE.out);
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: (i % COLS) * PITCH,
                  top: r * PITCH,
                  width: DOT,
                  height: DOT,
                  borderRadius: 2,
                  background: on > 0 ? alpha(C.device, 0.25 + 0.75 * on) : alpha(C.ink, 0.14),
                }}
              />
            );
          })}
          {lineOn > 0.01 && (
            <div
              style={{
                position: "absolute",
                left: -16,
                width: COLS * PITCH + 32,
                top: lineY - 1.5,
                height: 3,
                opacity: lineOn,
                background: C.ink,
                boxShadow: `0 0 10px ${alpha(C.ink, 0.35)}`,
              }}
            />
          )}
        </div>

        {/* Ledger */}
        {LEDGER.map((row, i) => {
          const t = ramp(frame, row.at, 14, EASE.snappy);
          const flip = ramp(frame, row.at + 14, 10, EASE.out);
          const top = LEDGER_Y + i * ROW_H;
          return (
            <div
              key={row.label}
              style={{
                position: "absolute",
                left: LEDGER_X,
                top,
                width: 760,
                opacity: t,
                transform: `translateY(${((1 - t) * 18).toFixed(2)}px)`,
              }}
            >
              <div
                style={{
                  fontFamily: FONTS.sans,
                  fontWeight: 600,
                  fontSize: 32,
                  color: C.muted,
                }}
              >
                {row.label}
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 26,
                  fontFamily: FONTS.mono,
                  fontWeight: 700,
                  fontSize: 76,
                  lineHeight: 1.15,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span style={{ color: alpha(C.ink, 0.45 + 0.1 * (1 - flip)) }}>{row.before}</span>
                <span style={{ color: C.muted, fontSize: 52, opacity: flip }}>→</span>
                <span style={{ color: C.device, opacity: flip }}>{row.after}</span>
              </div>
              {row.bars && (
                <div
                  style={{
                    position: "relative",
                    width: BAR_W,
                    height: 8,
                    borderRadius: 4,
                    background: alpha(C.ink, 0.1),
                    marginTop: 6,
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: 4,
                      width: BAR_W * mix(row.bars[0], row.bars[1], flip),
                      background: flip > 0.5 ? C.device : alpha(C.ink, 0.5),
                      minWidth: 8,
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}

        {/* Source credit */}
        <div
          style={{
            position: "absolute",
            left: GRID.x,
            top: 820,
            opacity: ramp(frame, SOURCE_AT, 12, EASE.out),
            fontFamily: FONTS.mono,
            fontWeight: 500,
            fontSize: 24,
            letterSpacing: "0.04em",
            color: C.muted,
            lineHeight: 1.6,
          }}
        >
          <div>{SOURCE}</div>
          <div>{SOURCE_NOTE}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
