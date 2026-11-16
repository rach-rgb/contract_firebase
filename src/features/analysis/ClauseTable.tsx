import type { ReactNode } from "react";
import type { ScrClause } from "@/core/clauses";
import { issueLabel, typeLabel } from "@/core/labels";
import { SeverityMark } from "@/components/Severity";
import { groupScrRows } from "./clauseView";

/** Every clause that was analyzed, with each finding's topic and risk level. */
export function ClauseTable({
  scrClauses,
  strict,
  view,
}: {
  scrClauses: ScrClause[];
  strict: boolean;
  /** Renders text with placeholders restored or shown, as the Real names toggle says. */
  view: (text: string) => ReactNode;
}) {
  const groups = groupScrRows(scrClauses);
  return (
    <details className="clauses-view">
      <summary>Clauses reviewed ({groups.length})</summary>
      {strict && (
        <p className="opt-hint">
          Strict mode: clause headings and text stay on your device; only a summary of each clause
          was shared.
        </p>
      )}
      <div className="clauses-table-wrap">
        <table className="clauses-table">
          <thead>
            <tr>
              <th>Clause</th>
              <th>Findings</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.clauseId}>
                <td>{view(g.heading)}</td>
                <td>
                  {g.rows.map((r) => (
                    <div className="finding" key={r.issueCode}>
                      {r.severity === "NONE" ? (
                        <span className="sev-none">None</span>
                      ) : (
                        <SeverityMark severity={r.severity} />
                      )}
                      <span>{issueLabel(r.issueCode)}</span>
                      <span className="finding-type">{typeLabel(r.clauseType)}</span>
                    </div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
