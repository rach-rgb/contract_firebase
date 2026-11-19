import type { ReactNode } from "react";
import type { ScrClause } from "@/core/clauses";
import { NO_SEVERITY } from "@/core/enums";
import { issueLabel, typeLabel } from "@/core/labels";
import { MODE_TEXT, WHERE } from "@/core/uiText";
import { SeverityMark } from "@/components/Severity";
import { Where, WhereIcon } from "@/components/Where";
import { groupScrRows, isCloudReviewed } from "./clauseView";
import { CLAUSE_STATUS, CLAUSE_STATUS_LABEL, type ClauseStatus } from "./clauseStatus";

/** Every clause that was analyzed, with each finding's topic, risk level and where it was checked. */
export function ClauseTable({
  scrClauses,
  strict,
  statuses,
  cloudReviewed,
  view,
}: {
  scrClauses: ScrClause[];
  strict: boolean;
  /** Set while the analysis runs: adds a Status column and opens the table. */
  statuses?: ReadonlyMap<string, ClauseStatus>;
  /** Rows the cloud also reviewed (see `cloudReviewedRows`). */
  cloudReviewed: ReadonlySet<string>;
  /** Renders text with labels restored or shown, as the Real names toggle says. */
  view: (text: string) => ReactNode;
}) {
  const groups = groupScrRows(scrClauses);
  const inProgress = statuses !== undefined;
  return (
    <details className="clauses-view" open={inProgress || undefined}>
      <summary>Clauses reviewed ({groups.length})</summary>
      {strict && (
        <p className="opt-hint">
          {MODE_TEXT.strict.name}: clause headings and text stay {WHERE.device.sentence}; the online
          AI got only each clause's topic.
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
              <th>Checked</th>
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
                  {inProgress ? (
                    i === 0 && (
                      <td rowSpan={g.rows.length}>
                        <span className={`status ${status}`}>{CLAUSE_STATUS_LABEL[status]}</span>
                      </td>
                    )
                  ) : (
                    <td>
                      <Where kind={isCloudReviewed(cloudReviewed, r) ? "cloud" : "device"} />
                    </td>
                  )}
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>
      {!inProgress && (
        <p className="where-key">
          <span className="where device">
            <WhereIcon kind="device" /> Reviewed {WHERE.device.sentence}
          </span>
          <span className="where cloud">
            <WhereIcon kind="cloud" /> Also reviewed {WHERE.cloud.sentence}
          </span>
        </p>
      )}
    </details>
  );
}
