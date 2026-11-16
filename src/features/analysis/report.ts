import type { PrivacyReceipt } from "@/core/gatekeeper";
import type { Analysis } from "@/core/types";
import type { Perspective } from "./agent";

/** Format an NDA analysis and optional privacy receipt as a downloadable Markdown report. */
export function formatMarkdownReport(
  analysis: Analysis,
  receipt: PrivacyReceipt | null,
  perspective: Perspective,
  restoreFn: (text: string) => string = (t) => t,
): string {
  const counts = { HIGH: 0, MEDIUM: 0, LOW: 0 };
  for (const r of analysis.risks) counts[r.severity]++;

  const lines: string[] = [
    "# NDA Risk Analysis Report",
    "",
    `- **Perspective**: ${perspective}`,
    `- **Engine**: ${analysis.source === "cloud" ? "Hybrid Agent (On-device + Cloud)" : "On-device only"}`,
    `- **Risks found**: ${analysis.risks.length} (${counts.HIGH} high, ${counts.MEDIUM} medium, ${counts.LOW} low)`,
    "",
    "## Summary",
    "",
    restoreFn(analysis.summary),
    "",
    "## Risks to Review",
    "",
  ];

  if (analysis.risks.length === 0) {
    lines.push("No significant risks identified.");
  } else {
    for (const r of analysis.risks) {
      const ref = r.clauseRef ? ` — ${restoreFn(r.clauseRef)}` : "";
      lines.push(`### [${r.severity}]${ref}`);
      lines.push("");
      if (r.evidence) {
        lines.push(`- **Evidence**: ${r.evidence}`);
        lines.push("");
      }
      lines.push(restoreFn(r.issue));
      if (r.suggestion) {
        lines.push("");
        lines.push(`**Playbook position:** ${restoreFn(r.suggestion)}`);
      }
      lines.push("");
    }
  }

  if (receipt) {
    lines.push("## Privacy Receipt");
    lines.push("");
    lines.push(`- **Mode**: ${receipt.mode}`);
    lines.push(`- **Total bytes sent to cloud**: ${receipt.totalBytesSent}`);
    lines.push(`- **Clauses sent**: ${receipt.clausesSent} / ${receipt.totalClauses}`);
    lines.push(`- **Canary hits**: ${receipt.totalCanaryHits}`);
    if (receipt.fallbackReason) {
      const label =
        receipt.fallbackReason === "quota"
          ? "Daily cloud quota reached"
          : receipt.fallbackReason === "timeout"
            ? "Cloud review timed out"
            : "Cloud error";
      lines.push(`- **Cloud fallback reason**: ${label}`);
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd() + "\n";
}
