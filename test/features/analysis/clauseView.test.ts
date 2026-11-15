import { describe, expect, it } from "vitest";
import type { ScrClause } from "@/core/clauses";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import { deriveClauseCloudStatus, groupScrRows } from "@/features/analysis/clauseView";

function makeReceipt(overrides?: Partial<PrivacyReceipt>): PrivacyReceipt {
  return {
    mode: "standard",
    totalBytesSent: 500,
    totalCanaryHits: 0,
    clausesSent: 1,
    totalClauses: 4,
    entries: [],
    ...overrides,
  };
}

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

describe("deriveClauseCloudStatus", () => {
  it("reports 'Pending' when receipt is null or initial_scr has not run yet", () => {
    expect(deriveClauseCloudStatus("C1", null)).toEqual({
      label: "Pending",
      kind: "pending",
    });

    const emptyReceipt = makeReceipt({ totalBytesSent: 0, clausesSent: 0, entries: [] });
    expect(deriveClauseCloudStatus("C1", emptyReceipt)).toEqual({
      label: "Pending",
      kind: "pending",
    });
  });

  it("reports per-clause cloud exposure solely from PrivacyReceipt entries", () => {
    const receipt = makeReceipt({
      entries: [
        { step: "initial_scr", bytesSent: 300, canaryHits: 0, status: "sent" },
        { step: "get_clause", clauseId: "C1", bytesSent: 120, canaryHits: 0, status: "sent" },
        { step: "get_clause", clauseId: "C2", bytesSent: 0, canaryHits: 0, status: "blocked" },
        { step: "ask_device", clauseId: "C3", bytesSent: 0, canaryHits: 0, status: "local-only" },
      ],
    });

    expect(deriveClauseCloudStatus("C1", receipt)).toEqual({
      label: "Masked text sent",
      kind: "sent",
    });
    expect(deriveClauseCloudStatus("C2", receipt)).toEqual({
      label: "Blocked by Gatekeeper",
      kind: "blocked",
    });
    expect(deriveClauseCloudStatus("C3", receipt)).toEqual({
      label: "Checked on-device (local-only)",
      kind: "local",
    });
    expect(deriveClauseCloudStatus("C4", receipt)).toEqual({
      label: "Metadata only",
      kind: "meta",
    });
  });

  it("reports 'Nothing was sent' when initial_scr was blocked or cloud_fallback occurred with 0 bytes", () => {
    const blockedInitial = makeReceipt({
      totalBytesSent: 0,
      clausesSent: 0,
      entries: [{ step: "initial_scr", bytesSent: 0, canaryHits: 0, status: "blocked" }],
    });
    expect(deriveClauseCloudStatus("C1", blockedInitial)).toEqual({
      label: "Nothing was sent",
      kind: "none",
    });

    const receipt = makeReceipt({
      totalBytesSent: 0,
      clausesSent: 0,
      entries: [
        { step: "initial_scr", bytesSent: 0, canaryHits: 0, status: "blocked" },
        { step: "cloud_fallback", bytesSent: 0, canaryHits: 0, status: "local-only" },
      ],
    });

    expect(deriveClauseCloudStatus("C1", receipt)).toEqual({
      label: "Nothing was sent",
      kind: "none",
    });
  });
});
