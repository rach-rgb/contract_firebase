import type { ReactNode } from "react";
import type { ScrClause } from "@/core/clauses";
import { NO_SEVERITY } from "@/core/enums";
import { issueLabel, typeLabel } from "@/core/labels";
import { SeverityMark } from "@/components/Severity";
import { groupScrRows } from "./clauseView";
import { CLAUSE_STATUS, CLAUSE_STATUS_LABEL, type ClauseStatus } from "./clauseStatus";

/** Every clause that was analyzed, with each finding's topic and risk level. */
export function ClauseTable({
  scrClauses,
  strict,
  statuses,
  view,
}: {
  scrClauses: ScrClause[];
  strict: boolean;
  /** Set while the analysis runs: adds a Status column and opens the table. */
  statuses?: ReadonlyMap<string, ClauseStatus>;
  /** Renders text with placeholders restored or shown, as the Real names toggle says. */
  view: (text: string) => ReactNode;
}) {
  const groups = groupScrRows(scrClauses);
  const inProgress = statuses !== undefined;
  return (
    <details className="clauses-view" open={inProgress || undefined}>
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
              {inProgress && <th>Status</th>}
            </tr>
          </thead>
          <tbody>
            {groups.flatMap((g) => {
              const status = statuses?.get(g.clauseId) ?? CLAUSE_STATUS.REVIEWED;
              return g.rows.map((r, i) => (
                <tr
                  key={`${g.clauseId}-${r.issueCode}`}
                  className={status === CLAUSE_STATUS.REVIEWING ? "row-active" : undefined}
                >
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
                  {inProgress && i === 0 && (
                    <td rowSpan={g.rows.length}>
                      <span className={`status ${status}`}>{CLAUSE_STATUS_LABEL[status]}</span>
                    </td>
                  )}
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
