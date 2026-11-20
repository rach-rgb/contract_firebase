import type { PrivacyMode } from "./gatekeeper";
import type { RiskEvidence } from "./types";

/**
 * Reader-facing wording that more than one screen shares. The terms come from
 * docs/ui-glossary.md; change a word here, not in the screens.
 */

/** Where data is handled. Always written as a pair: "on this device" / "online". */
export const WHERE = {
  device: { sentence: "on this device", label: "On this device" },
  cloud: { sentence: "online", label: "Online" },
} as const;

/** Rail steps, in order. */
export const STEP_LABELS = [
  "Set up",
  "Add a contract",
  "Check before sending",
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
    summary:
      "The online AI reads only each clause's topic and risk level. Contract wording stays on this device.",
    detail:
      "The online AI sees only each clause's topic and risk level. The wording of your contract never leaves this device.",
    tip: "Contract wording stays on this device",
  },
  standard: {
    name: "Topics + masked text",
    summary:
      "Sends clause topics plus needed clause wording with names, numbers and amounts hidden. Suggestions are more detailed.",
    detail:
      "Names, numbers and amounts are hidden first. When needed, the online AI can read a clause with those values hidden, giving more detailed suggestions.",
    tip: "Names, numbers and amounts are hidden before sending",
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

/** Three-tier evidence badges showing how a finding was verified. */
export const EVIDENCE_LABEL: Record<RiskEvidence, string> = {
  SCR: "Topic check",
  ask_device: `Checked ${WHERE.device.sentence}`,
  get_clause: "Checked in masked text",
};

/**
 * What the analysis screen says is happening, by step. Internal step names never reach the screen;
 * a step without a phrase shows GENERIC_STEP.
 */
export const STEP_PHRASES: Record<string, string> = {
  initial_scr: "Sending clause topics to the online AI",
  get_clause: "The online AI asked to read a clause",
  ask_device: `Checking a clause ${WHERE.device.sentence}`,
  on_device_review: `Reviewing ${WHERE.device.sentence}`,
  verifier: `Cross-checking the results ${WHERE.device.sentence}`,
  cloud_model_switch: "Trying a backup online reviewer",
  cloud_fallback: `Switching to a review ${WHERE.device.sentence}`,
};
export const GENERIC_STEP = "Working…";
/** Shown instead of the step phrase when the Gatekeeper stopped a request. */
export const BLOCKED_STEP = "Stopped a request that wasn't safe to send";
