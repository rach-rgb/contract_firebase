import type { ReactNode } from "react";
import type { ScrClause } from "@/core/clauses";
import { NO_SEVERITY } from "@/core/enums";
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
              <th>Topic</th>
              <th>Finding</th>
              <th>Risk level</th>
            </tr>
          </thead>
          <tbody>
            {groups.flatMap((g) =>
              g.rows.map((r, i) => (
                <tr key={`${g.clauseId}-${r.issueCode}`}>
                  {i === 0 && <td rowSpan={g.rows.length}>{view(g.heading)}</td>}
                  <td>{typeLabel(r.clauseType)}</td>
                  <td>{issueLabel(r.issueCode)}</td>
                  <td>
                    {r.severity === NO_SEVERITY ? (
                      <span className="sev-none">None</span>
                    ) : (
                      <SeverityMark severity={r.severity} />
                    )}
                  </td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </details>
  );
}
