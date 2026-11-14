import type { Severity } from "@/core/types";

export const SEVERITY_ICON: Record<Severity, React.ReactNode> = {
  HIGH: (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 2l7 12H1z" fill="currentColor" />
    </svg>
  ),
  MEDIUM: (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.5l6.5 6.5L8 14.5 1.5 8z" fill="currentColor" />
    </svg>
  ),
  LOW: (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="currentColor" />
    </svg>
  ),
};

export const SEVERITY_NAME: Record<Severity, string> = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

/** Icon shape plus a word, so severity never depends on color alone. */
export function SeverityMark({ severity }: { severity: Severity }) {
  return (
    <div className={`sev ${severity.toLowerCase()}`}>
      {SEVERITY_ICON[severity]}
      {SEVERITY_NAME[severity]}
    </div>
  );
}
