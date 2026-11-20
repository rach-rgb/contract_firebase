// The single source of truth for the edit. Scene lengths, which recording frames play, captions,
// effect cue points and sound cues all live here; components and the SRT export read from it.
// To re-time a scene, edit its `segs` or `dur` and every later scene, caption and cue moves with it.
// Clip ids and their source in/out points live in ../clips.json (run `npm run clips` after editing).

export const FPS = 30;

/** Scene 10 (line carry) beats, scene-relative: bands collapse, camera pans, line closes to the edge. */
export const OUTRO = { collapse: 16, pan0: 28, pan1: 84, close: 24 } as const;
export const OUTRO_SETTLE = OUTRO.pan1 + OUTRO.close;

export type ClipId =
  | "a3-setup"
  | "a4-upload"
  | "a5-hiding"
  | "a6-review"
  | "a7-hybrid"
  | "a8-result"
  | "b9-topics"
  | "b9-send"
  | "b9-summary";

/** Play clip frames [from, to), or hold one clip frame for `hold` frames. Clip frames are 30fps. */
export type Seg =
  { clip: ClipId; from: number; to: number } | { clip: ClipId; at: number; hold: number };

/** [start, end, text] in scene-relative frames. Captions: ≤12 words, ≥75 frames on screen. */
export type Caption = [number, number, string];

type SceneDef = {
  id: SceneId;
  kind: "mg" | "app";
  /** Motion-graphics length. App scenes take their length from `segs`. */
  dur?: number;
  segs?: Seg[];
  captions: Caption[];
  /** Text burned into a title card: goes to the SRT only, not the caption overlay. */
  srtOnly?: Caption[];
};

export type SceneId =
  "s0" | "s1" | "s1b" | "s2" | "s3" | "s4" | "s5" | "s6" | "s7" | "s8" | "s8b" | "s9" | "s10";

export const segLength = (s: Seg) => ("hold" in s ? s.hold : s.to - s.from);

// Scene 6 freeze point (a6-review clip frame): just after switching back to "Hidden version".
const S6_FREEZE_AT = 375;
const S6_FREEZE_LEN = 90;
// Scene 9: b9-send frame where the "Reviewed on this device" badge appears, and how long to hold it.
const S9_BADGE_AT = 251;
const S9_HOLD = 60;

const DEFS: SceneDef[] = [
  { id: "s0", kind: "mg", dur: 90, captions: [] },
  {
    id: "s1",
    kind: "mg",
    dur: 240,
    captions: [
      [0, 120, "Want an AI to review your NDA before you sign?"],
      [120, 240, "That means sending names, amounts and bank details online."],
    ],
  },
  {
    id: "s1b",
    kind: "mg",
    dur: 180,
    captions: [],
    srtOnly: [[0, 180, "Your NDA is confidential. AI shouldn't see it raw."]],
  },
  {
    id: "s2",
    kind: "mg",
    dur: 450,
    captions: [
      [0, 150, "Private analysis on this device hides names, numbers and amounts."],
      [150, 300, "The online AI reads clause topics, never your raw wording."],
      [300, 450, "When it needs a detail, it asks this device."],
    ],
  },
  {
    id: "s3",
    kind: "app",
    segs: [{ clip: "a3-setup", from: 0, to: 300 }],
    captions: [[30, 300, "It runs in Chrome. Private analysis on this device is ready."]],
  },
  {
    id: "s4",
    kind: "app",
    segs: [{ clip: "a4-upload", from: 0, to: 420 }],
    captions: [
      [0, 210, "Pick the contract type and your side of the deal."],
      [210, 420, "Load a sample NDA. It's read inside the browser."],
    ],
  },
  {
    id: "s5",
    kind: "app",
    segs: [{ clip: "a5-hiding", from: 0, to: 420 }],
    captions: [
      [0, 210, "Hiding runs only on this device. Nothing goes online."],
      [210, 420, "Built-in rules catch the obvious. Automatic checks find the rest."],
    ],
  },
  {
    id: "s6",
    kind: "app",
    segs: [
      { clip: "a6-review", from: 0, to: S6_FREEZE_AT },
      { clip: "a6-review", at: S6_FREEZE_AT, hold: S6_FREEZE_LEN },
      { clip: "a6-review", from: S6_FREEZE_AT, to: 510 },
    ],
    captions: [
      [0, 210, "Before anything is sent, see exactly what the online AI reads."],
      [210, S6_FREEZE_AT, "Switch to Original to check. Only you see it."],
      [S6_FREEZE_AT + S6_FREEZE_LEN, 600, "Missed something? Type it, and it's hidden too."],
    ],
  },
  {
    id: "s7",
    kind: "app",
    segs: [{ clip: "a7-hybrid", from: 0, to: 720 }],
    captions: [
      [40, 270, "Only clause topics go to the online AI."],
      [270, 495, "For risky clauses, it asks this device a yes/no question."],
      [495, 720, "Private analysis reads the original here and answers YES or NO."],
    ],
  },
  {
    id: "s8",
    kind: "app",
    segs: [{ clip: "a8-result", from: 0, to: 600 }],
    captions: [
      [0, 300, "Each risk shows its evidence and a suggested change."],
      [300, 470, "Every clause shows where it was checked."],
      [470, 600, "The privacy summary records exactly what went online."],
    ],
  },
  {
    id: "s8b",
    kind: "mg",
    dur: 105,
    captions: [],
    srtOnly: [[0, 105, "If the online AI can't answer, this device does."]],
  },
  {
    id: "s9",
    kind: "app",
    segs: [
      { clip: "b9-topics", from: 0, to: 180 },
      { clip: "b9-send", from: 0, to: 285 },
      { clip: "b9-send", at: 284, hold: S9_HOLD },
      { clip: "b9-summary", from: 0, to: 135 },
    ],
    captions: [
      [0, 180, "Topics only: the contract's wording never leaves the device."],
      [180, 180 + S9_BADGE_AT, "Now we're offline. The review continues on this device."],
      [180 + S9_BADGE_AT, 660, "Clearly labeled, with the same checks."],
    ],
  },
  {
    id: "s10",
    kind: "mg",
    dur: 330,
    captions: [],
    srtOnly: [[100, 330, "Contract Check. Detailed online review. Private on this device."]],
  },
];

export type Scene = SceneDef & { from: number; dur: number };

export const SCENES: Scene[] = (() => {
  let at = 0;
  return DEFS.map((d) => {
    const dur = d.segs ? d.segs.reduce((n, s) => n + segLength(s), 0) : (d.dur ?? 0);
    const scene = { ...d, from: at, dur };
    at += dur;
    return scene;
  });
})();

export const SHOTS = Object.fromEntries(SCENES.map((s) => [s.id, s])) as Record<SceneId, Scene>;
export const TOTAL = SCENES.reduce((n, s) => n + s.dur, 0);

/** Absolute frame cue points for effects. */
export const CUES = {
  /** Data-location frame grows in. */
  frameIn: [SHOTS.s3.from, SHOTS.s9.from],
  /** Frame flips teal → indigo on the "Send for analysis" click (a7-hybrid frame 30). */
  flipToOnline: SHOTS.s7.from + 30,
  /** Frame flips indigo → teal when "Reviewed on this device" appears. */
  flipToDevice: SHOTS.s9.from + 180 + S9_BADGE_AT,
  /** Scene 6 freeze-annotate starts. */
  freeze: SHOTS.s6.from + S6_FREEZE_AT,
  freezeLen: S6_FREEZE_LEN,
  /** Scene 8: trace around the "Checked" column, then underline the privacy value. */
  trace: SHOTS.s8.from + 450,
  underline: SHOTS.s8.from + 522,
  /** Scene 9: reticle locks onto the "Reviewed on this device" badge. */
  reticle: SHOTS.s9.from + 180 + S9_BADGE_AT + 6,
  reticleEnd: SHOTS.s9.from + 180 + 285 + S9_HOLD,
  /** Scene 9: the "offline" chip in the frame band. */
  offline: [SHOTS.s9.from + 180, SHOTS.s9.from + SHOTS.s9.dur] as [number, number],
} as const;

/** Absolute captions for the overlay. */
export const CAPTIONS = SCENES.flatMap((s) =>
  s.captions.map(([a, b, text]) => ({ from: s.from + a, to: s.from + b, text })),
);

/** Captions plus title-card text, in time order, for the SRT export. */
export const SRT_CUES = SCENES.flatMap((s) =>
  [...s.captions, ...(s.srtOnly ?? [])].map(([a, b, text]) => ({
    from: s.from + a,
    to: s.from + b,
    text,
  })),
).sort((x, y) => x.from - y.from);

/**
 * Sound cues, all kept very quiet. `src` is a path under public/; sources, licences and loudness
 * analysis are in public/audio/sfx/FREESOUND-CREDITS.md and audio-manifest.json. Cues whose file is
 * missing are skipped. Volumes were set from the measured peaks: scan −14 dBFS, click −1 dBFS
 * (onset at 5ms, so it lands on the flip frame), tap −23 dBFS.
 */
export const SFX: {
  id: string;
  from: number;
  src: string;
  volume: number;
  durationInFrames?: number;
  /** Fade to silence over the last N frames of `durationInFrames`. */
  fadeOut?: number;
}[] = [
  {
    id: "scan",
    from: SHOTS.s1.from + 6,
    src: "audio/sfx/fs-859535.mp3",
    volume: 0.45,
    durationInFrames: 74,
    fadeOut: 20,
  },
  { id: "flip-online", from: CUES.flipToOnline, src: "audio/sfx/fs-872341.mp3", volume: 0.18 },
  { id: "flip-device", from: CUES.flipToDevice, src: "audio/sfx/fs-872341.mp3", volume: 0.18 },
  {
    id: "settle",
    from: SHOTS.s10.from + OUTRO_SETTLE,
    src: "audio/sfx/fs-54407.mp3",
    volume: 1,
  },
];

/**
 * Narration lines for the voiced version: the same text as the captions and title cards, so voice
 * and text always match. Each id is stable while the scene's line order stays the same.
 */
export const NARRATION = SCENES.flatMap((s) =>
  [...s.captions, ...(s.srtOnly ?? [])]
    .sort((x, y) => x[0] - y[0])
    .map(([a, b, text], i) => ({ id: `${s.id}-${i + 1}`, from: s.from + a, to: s.from + b, text })),
);
