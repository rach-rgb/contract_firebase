import type { ReactNode } from "react";
import type { ScrClause } from "@/core/clauses";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import { SeverityMark } from "@/components/Severity";
import { deriveClauseCloudStatus, groupScrRows } from "./clauseView";

/**
 * "What Gemini saw": one row per clause with the SCR findings that were (or would be) sent, and
 * what the Privacy Receipt says actually left the device for that clause.
 */
export function ClauseTable({
  scrClauses,
  receipt,
  strict,
  view,
}: {
  scrClauses: ScrClause[];
  receipt: PrivacyReceipt | null;
  strict: boolean;
  /** Renders text with placeholders restored or shown, as the Real names toggle says. */
  view: (text: string) => ReactNode;
}) {
  const groups = groupScrRows(scrClauses);
  return (
    <details className="clauses-view">
      <summary>What Gemini saw ({groups.length} clauses)</summary>
      {strict && (
        <p className="opt-hint">
          Strict mode: clause headings and text stay on this device; only the findings below were
          shared.
        </p>
      )}
      <div className="clauses-table-wrap">
        <table className="clauses-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>{strict ? "Heading (not sent)" : "Heading"}</th>
              <th>Findings sent (SCR)</th>
              <th>Cloud exposure</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => {
              const cloud = deriveClauseCloudStatus(g.clauseId, receipt);
              return (
                <tr key={g.clauseId}>
                  <td>{g.clauseId}</td>
                  <td>{view(g.heading)}</td>
                  <td>
                    {g.rows.map((r) => (
                      <div className="finding" key={r.issueCode}>
                        {r.severity === "NONE" ? (
                          <span className="sev-none">None</span>
                        ) : (
                          <SeverityMark severity={r.severity} />
                        )}
                        <code>{r.issueCode}</code>
                        <span className="finding-type">{r.clauseType}</span>
                      </div>
                    ))}
                  </td>
                  <td>
                    <span className={`cloud-pill is-${cloud.kind}`}>{cloud.label}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
