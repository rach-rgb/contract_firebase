import { describe, expect, it } from "vitest";
import type { ScrClause } from "@/core/clauses";
import type { Analysis } from "@/core/types";
import { cloudReviewedRows, groupScrRows, isCloudReviewed } from "@/features/analysis/clauseView";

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

describe("cloudReviewedRows", () => {
  const risk = { clauseId: "C4", issueCode: "UNILATERAL_AMENDMENT", severity: "HIGH", issue: "x" };
  const analysis = (over: Partial<Analysis>) =>
    ({ source: "cloud", risks: [risk], ...over }) as unknown as Analysis;
  const row = (clauseId: string, issueCode: string) =>
    ({ clauseId, issueCode }) as unknown as ScrClause;

  it("marks only the rows the cloud's review has a risk for", () => {
    const keys = cloudReviewedRows(analysis({}));
    expect(isCloudReviewed(keys, row("C4", "UNILATERAL_AMENDMENT"))).toBe(true);
    expect(isCloudReviewed(keys, row("C4", "NONE"))).toBe(false);
    expect(isCloudReviewed(keys, row("C1", "UNILATERAL_AMENDMENT"))).toBe(false);
  });

  it("marks nothing when the review was made on this device", () => {
    expect(cloudReviewedRows(analysis({ source: "on-device" })).size).toBe(0);
    expect(cloudReviewedRows(analysis({ inferenceSource: "ON_DEVICE" })).size).toBe(0);
  });
});
