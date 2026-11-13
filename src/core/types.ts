/** Domain types shared by the lib layer and the UI. Types only: no runtime code. */

// ---- masking ----

export interface Entity {
  type: string;
  text: string;
}

/** How a value was detected: shared regex rules or the on-device model. */
export type MaskSource = "pattern" | "model";

export interface MaskItem {
  type: string;
  source: MaskSource;
}

export interface MaskResult {
  maskedText: string;
  /** placeholder -> original. Browser memory only; never sent anywhere. */
  map: Map<string, string>;
  /** placeholder -> type and detection source, for the review screen. */
  items: Map<string, MaskItem>;
}

// ---- analysis ----

export type Severity = "HIGH" | "MEDIUM" | "LOW";

export interface Risk {
  clauseRef?: string;
  severity: Severity;
  issue: string;
  suggestion?: string;
}

export interface Analysis {
  source: "cloud" | "on-device";
  summary: string;
  risks: Risk[];
}
