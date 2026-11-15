import type { Severity } from "@/core/types";

const SEVERITY_ORDER: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

/** Highest severity first; items of equal severity keep their order. */
export function bySeverity<T extends { severity: Severity }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export function countBySeverity(
  risks: readonly { severity: Severity }[],
): Record<Severity, number> {
  const counts = { HIGH: 0, MEDIUM: 0, LOW: 0 };
  for (const r of risks) counts[r.severity]++;
  return counts;
}
