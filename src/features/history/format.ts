import type { HistoryFinding } from "@/core/types";

const parse = (date: string) => new Date(`${date}T00:00:00`);

/** "Nov 12" */
export const shortDate = (date: string) =>
  parse(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** "November 2026" */
export const monthLabel = (date: string) =>
  parse(date).toLocaleDateString("en-US", { month: "long", year: "numeric" });

/** Whether the row has hidden findings or suggested changes to reveal with "Show detail". */
export const canExpandFindings = (findings: readonly HistoryFinding[], topCount: number): boolean =>
  findings.length > topCount || findings.some((f) => Boolean(f.suggestion));
