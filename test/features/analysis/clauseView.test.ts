import { describe, expect, it } from "vitest";
import type { ScrClause } from "@/core/clauses";
import { groupScrRows } from "@/features/analysis/clauseView";

describe("groupScrRows", () => {
  it("gives one group per clause in document order, with all its findings", () => {
    const row = (clauseId: string, issueCode: string) =>
      ({ clauseId, heading: `h-${clauseId}`, issueCode }) as unknown as ScrClause;
    const groups = groupScrRows([
      row("C1", "NONE"),
      row("C4", "UNILATERAL_AMENDMENT"),
      row("C4", "EXCESSIVE_LIQUIDATED_DAMAGES"),
      row("C5", "NONE"),
    ]);
    expect(groups.map((g) => [g.clauseId, g.heading, g.rows.map((r) => r.issueCode)])).toEqual([
      ["C1", "h-C1", ["NONE"]],
      ["C4", "h-C4", ["UNILATERAL_AMENDMENT", "EXCESSIVE_LIQUIDATED_DAMAGES"]],
      ["C5", "h-C5", ["NONE"]],
    ]);
  });
});
