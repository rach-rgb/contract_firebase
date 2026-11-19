import type { ScrClause } from "@/core/clauses";
import type { Analysis } from "@/core/types";

export interface ClauseGroup {
  clauseId: string;
  heading: string;
  /** The clause's SCR rows, one per finding (or one with issue NONE). */
  rows: ScrClause[];
}

/** Group SCR rows by clause, keeping document order, for a one-row-per-clause table. */
export function groupScrRows(rows: readonly ScrClause[]): ClauseGroup[] {
  const groups = new Map<string, ClauseGroup>();
  for (const row of rows) {
    const group = groups.get(row.clauseId);
    if (group) group.rows.push(row);
    else groups.set(row.clauseId, { clauseId: row.clauseId, heading: row.heading, rows: [row] });
  }
  return [...groups.values()];
}

const rowKey = (clauseId: string, issueCode: string) => `${clauseId}|${issueCode}`;

/**
 * Rows of the clause table the cloud reviewed. Every row comes from the scan on this device; a row
 * also counts as reviewed in the cloud when the cloud's review has a risk for the same clause and
 * issue. A review made on this device never counts.
 */
export function cloudReviewedRows(analysis: Analysis): Set<string> {
  const cloud = analysis.source === "cloud" && analysis.inferenceSource !== "ON_DEVICE";
  const keys = new Set<string>();
  if (!cloud) return keys;
  for (const r of analysis.risks) {
    if (r.clauseId && r.issueCode) keys.add(rowKey(r.clauseId, r.issueCode));
  }
  return keys;
}

export const isCloudReviewed = (keys: ReadonlySet<string>, row: ScrClause) =>
  keys.has(rowKey(row.clauseId, row.issueCode));
