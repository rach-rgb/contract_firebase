import type { ScrClause } from "@/core/clauses";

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
