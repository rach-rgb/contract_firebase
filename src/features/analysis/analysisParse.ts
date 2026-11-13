import type { Risk, Severity } from "@/core/types";

const SEVERITY_ORDER: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

export interface ParsedAnalysis {
  summary: string;
  risks: Risk[];
}

function toSeverity(value: unknown): Severity {
  const v = typeof value === "string" ? value.toUpperCase() : "";
  return v in SEVERITY_ORDER ? (v as Severity) : "LOW"; // unknown severity: don't drop the risk
}

function toRisk(raw: unknown): Risk | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.issue !== "string" || !r.issue.trim()) return null;
  return {
    severity: toSeverity(r.severity),
    issue: r.issue,
    ...(typeof r.clauseRef === "string" && { clauseRef: r.clauseRef }),
    ...(typeof r.suggestion === "string" && { suggestion: r.suggestion }),
  };
}

/** Parse a model's `{ summary, risks }` JSON. Throws on malformed output so callers can fall back. */
export function parseAnalysis(text: string): ParsedAnalysis {
  const data = JSON.parse(text) as { summary?: unknown; risks?: unknown } | null;
  if (!data || typeof data.summary !== "string") {
    throw new Error("The model returned an unexpected response (no summary).");
  }
  const risks = (Array.isArray(data.risks) ? data.risks : [])
    .map(toRisk)
    .filter((r): r is Risk => r !== null);
  return { summary: data.summary, risks };
}

/** Most severe first; stable for equal severities. */
export function sortRisks(risks: Risk[]): Risk[] {
  return [...risks].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}
