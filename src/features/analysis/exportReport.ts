import type { HistoryEntry, InferenceSource, Severity } from "@/core/types";
import { bySeverity } from "@/core/severity";
import { buildZip } from "@/core/zip";

export const REPORT_DISCLAIMER =
  "Not legal advice. This is an automated review; have a lawyer check the contract.";
export const SEVERITY_LABEL: Record<Severity, string> = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};
const FILE_NAME_MAX = 60;

export interface ReportClauseRow {
  topic: string;
  finding: string;
  /** "None" when the clause raised no issue. */
  risk: string;
}

export interface ReportClauseGroup {
  heading: string;
  rows: ReportClauseRow[];
}

export interface ReportClause {
  heading: string;
  topic: string;
  finding: string;
  /** "None" when the clause raised no issue. */
  risk: string;
}

export interface Report {
  title: string;
  /** Label of the contract type, e.g. "NDA". */
  contractType: string;
  /** Local date, YYYY-MM-DD. */
  date: string;
  source: HistoryEntry["source"];
  inferenceSource?: InferenceSource;
  summary: string;
  findings: HistoryEntry["findings"];
  /** Every clause that was analyzed, grouped by clause. */
  clauseGroups?: ReportClauseGroup[];
  /** Every clause that was analyzed, including those with no issue (legacy flat list). */
  clauses?: ReportClause[];
}

export const reportOf = (entry: HistoryEntry, contractType: string): Report => ({
  title: entry.title,
  contractType,
  date: entry.date,
  source: entry.source,
  summary: entry.summary,
  findings: entry.findings,
});

/** The report as Markdown: verdict, findings with clause, severity and suggested change, disclaimer. */
export function buildReport(report: Report): string {
  const findings = bySeverity(report.findings);
  const analyzedBy =
    report.inferenceSource === "on_device"
      ? "Gemini Nano (on-device)"
      : report.source === "cloud"
        ? "Gemini"
        : "On-device quick analysis";
  const lines = [
    `# ${report.title}`,
    "",
    `- Contract type: ${report.contractType}`,
    `- Date: ${report.date}`,
    `- Analyzed by: ${analyzedBy}`,
    "",
    ...(report.summary ? ["## Summary", "", report.summary, ""] : []),
    `## Findings (${findings.length})`,
    "",
  ];
  if (findings.length === 0) lines.push("No risks found.", "");
  findings.forEach((f, i) => {
    lines.push(`### ${i + 1}. [${SEVERITY_LABEL[f.severity]}] ${f.clauseRef ?? "General"}`, "");
    lines.push(f.issue, "");
    if (f.suggestion) lines.push(`**Suggested change:** ${f.suggestion}`, "");
  });

  const groups: ReportClauseGroup[] =
    report.clauseGroups ??
    (report.clauses
      ? [
          ...report.clauses
            .reduce<Map<string, ReportClauseGroup>>((acc, c) => {
              let group = acc.get(c.heading);
              if (!group) {
                group = { heading: c.heading, rows: [] };
                acc.set(c.heading, group);
              }
              group.rows.push({ topic: c.topic, finding: c.finding, risk: c.risk });
              return acc;
            }, new Map())
            .values(),
        ]
      : []);

  if (groups.length > 0) {
    const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
    lines.push(`## Clauses reviewed (${groups.length})`, "");
    lines.push("| # | Clause | Topic | Finding | Risk level |", "|---|---|---|---|---|");
    groups.forEach((g, gIdx) => {
      g.rows.forEach((r, rIdx) => {
        const num = rIdx === 0 ? String(gIdx + 1) : "";
        const heading = rIdx === 0 ? cell(g.heading) : "";
        lines.push(
          `| ${num} | ${heading} | ${cell(r.topic)} | ${cell(r.finding)} | ${cell(r.risk)} |`,
        );
      });
    });
    lines.push("");
  }
  lines.push("---", "", `_${REPORT_DISCLAIMER}_`, "");
  return lines.join("\n");
}

/** A safe file name stem: letters, digits, dots, dashes; placeholders lose their brackets. */
export function fileStem(title: string): string {
  const stem = title
    .replace(/[\[\]]/g, "")
    .replace(/[^\p{L}\p{N}._-]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, FILE_NAME_MAX);
  return stem || "report";
}

export const reportFileName = (report: Pick<Report, "title" | "date">) =>
  `${report.date}_${fileStem(report.title)}.md`;

/** One .md per report. Names are made unique so no report overwrites another. */
export function buildReportsZip(reports: readonly Report[]): Uint8Array<ArrayBuffer> {
  const used = new Map<string, number>();
  const files = reports.map((r) => {
    const base = reportFileName(r).replace(/\.md$/, "");
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return { name: `${n === 1 ? base : `${base}_${n}`}.md`, content: buildReport(r) };
  });
  return buildZip(files);
}
