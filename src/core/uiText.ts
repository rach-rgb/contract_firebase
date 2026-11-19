import type { PrivacyMode } from "./gatekeeper";
import type { RiskEvidence } from "./types";

/**
 * Reader-facing wording that more than one screen shares. The terms come from
 * docs/ui-glossary.md; change a word here, not in the screens.
 */

/** Where data is handled. Always written as a pair: "on this device" / "in the cloud". */
export const WHERE = {
  device: { sentence: "on this device", label: "On this device" },
  cloud: { sentence: "in the cloud", label: "In the cloud" },
} as const;

/** Rail steps, in order. */
export const STEP_LABELS = [
  "Set up",
  "Add a contract",
  "Check hidden info",
  "Analyze",
  "Results",
] as const;

/** How much of the contract the cloud gets. Names are shown instead of Strict / Standard. */
export const MODE_TEXT: Record<
  PrivacyMode,
  { name: string; summary: string; detail: string; tip: string }
> = {
  strict: {
    name: "Topics only",
    summary: "The cloud gets only each clause's topic and risk level.",
    detail:
      "The cloud sees only the topic and risk level of each clause. The wording of your contract never leaves this device.",
    tip: "The wording of your contract stays on this device",
  },
  standard: {
    name: "Topics and text",
    summary: "The cloud also gets clause text, with sensitive info hidden, when it needs it.",
    detail:
      "Names, numbers and amounts are hidden first. The cloud can then ask to read a clause with those values hidden, which gives more detailed suggestions.",
    tip: "Sends clause text with sensitive info hidden, when needed",
  },
};

/** Name of the mode in a sentence, e.g. "Continue with summaries only". */
export const modeInSentence = (mode: PrivacyMode) => MODE_TEXT[mode].name.toLowerCase();

/** Tools of the review screen. */
export const HIDE_TOOLS = {
  hide: "Hide",
  show: "Show",
  typedPlaceholder: "Or type text to hide",
  typedLabel: "Text to hide",
  group: "Hiding tools",
  filterGroup: "Filter by type",
} as const;

/** The two views of the contract on the review screen. */
export const VIEW_LABELS = {
  hidden: "Hidden version",
  original: "Original",
} as const;

/** Evidence badges on a finding. */
export const EVIDENCE_LABEL: Record<RiskEvidence, string> = {
  ask_device: `Double-checked ${WHERE.device.sentence}`,
  get_clause: "Checked against the clause text",
  SCR: `Scanned ${WHERE.device.sentence}`,
};

/**
 * What the analysis screen says is happening, by step. Internal step names never reach the screen;
 * a step without a phrase shows GENERIC_STEP.
 */
export const STEP_PHRASES: Record<string, string> = {
  initial_scr: "Sending clause topics to the cloud",
  get_clause: "The cloud asked to read a clause",
  ask_device: `Checking a clause ${WHERE.device.sentence}`,
  on_device_review: `Reviewing ${WHERE.device.sentence}`,
  verifier: `Cross-checking the results ${WHERE.device.sentence}`,
  cloud_model_switch: "Trying a backup reviewer in the cloud",
  cloud_fallback: `Switching to a review ${WHERE.device.sentence}`,
};
export const GENERIC_STEP = "Working…";
/** Shown instead of the step phrase when the Gatekeeper stopped a request. */
export const BLOCKED_STEP = "Stopped a request that wasn't safe to send";
