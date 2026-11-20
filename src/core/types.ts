/** Domain types shared by the lib layer and the UI. Types only: no runtime code. */

import type { Severity } from "@/core/enums";

// ---- masking ----

export interface Entity {
  type: string;
  text: string;
}

/** How a value was masked: shared regex rules, the on-device model, or the user. */
export type MaskSource = "pattern" | "model" | "user";

export interface MaskItem {
  type: string;
  source: MaskSource;
}

/** Instruction-like text aimed at a model, found locally. Holds no contract text. */
export interface InjectionFlag {
  clauseId: string;
  /** Where to look, for the user: a section heading or a fallback such as "the opening text". */
  section: string;
  pattern: string;
}

export interface MaskResult {
  maskedText: string;
  /** placeholder -> original. Browser memory only; never sent anywhere. */
  map: Map<string, string>;
  /** placeholder -> type and detection source, for the review screen. */
  items: Map<string, MaskItem>;
}

// ---- analysis ----

export type RiskEvidence = "SCR" | "ask_device" | "get_clause";

export interface Risk {
  /** SCR clause and issue this risk belongs to; set for agent results. */
  clauseId?: string;
  issueCode?: string;
  clauseRef?: string;
  severity: Severity;
  issue: string;
  suggestion?: string;
  evidence?: RiskEvidence;
}

export type CloudFallbackReason = "quota" | "timeout" | "error";

export type InferenceSourceType = "IN_CLOUD" | "ON_DEVICE";

export interface Analysis {
  source: "cloud" | "on-device";
  /** SDK-reported inference location when a hybrid/strict review completes. */
  inferenceSource?: InferenceSourceType;
  risks: Risk[];
  fallbackReason?: CloudFallbackReason;
  /** What the local verifier changed in the cloud review. */
  verifier?: { rejected: number; restored: number };
}

// ---- contract types ----

export interface ContractType {
  id: string;
  label: string;
  description: string;
  /** Only enabled types can be analyzed. */
  enabled: boolean;
  /** What the analysis covers, shown on the upload screen. */
  checklist: string[];
}

// ---- history (browser localStorage) ----

export interface HistoryFinding {
  severity: Severity;
  clauseRef?: string;
  issue: string;
  suggestion?: string;
}

/** One finished analysis. Placeholders only: never raw text and never the placeholder map. */
export interface HistoryEntry {
  id: string;
  /** File name with any masked value replaced by its placeholder. */
  title: string;
  contractType: string;
  /** Local date, YYYY-MM-DD. */
  date: string;
  source: Analysis["source"];
  inferenceSource?: InferenceSourceType;
  maskCount: number;
  /** Risk counts of the full analysis, even when fewer findings fit in the saved history. */
  counts: Record<Severity, number>;
  /** Highest severity first; may hold fewer than the counts say. */
  findings: HistoryFinding[];
}
