import { describe, expect, it } from "vitest";
import type { ScrClause } from "@/core/clauses";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import { groupScrRows } from "@/features/analysis/clauseView";
import { clauseStatuses, countReviewed } from "@/features/analysis/clauseStatus";

const row = (clauseId: string, confidence: string, injectionFlag = false) =>
  ({ clauseId, heading: clauseId, confidence, injectionFlag }) as unknown as ScrClause;
const receipt = (...ids: string[]) =>
  ({
    entries: ids.map((clauseId) => ({ step: "get_clause", clauseId, status: "sent" })),
  }) as unknown as PrivacyReceipt;

describe("clauseStatuses", () => {
  const groups = groupScrRows([
    row("C1", "HIGH"),
    row("C2", "UNKNOWN"),
    row("C3", "LOW"),
    row("C4", "UNKNOWN"),
    row("C5", "UNKNOWN"),
  ]);

  it("marks judged clauses reviewed, the queue head reviewing, the rest waiting", () => {
    const s = clauseStatuses(groups, null, true);
    expect([...s.values()]).toEqual(["reviewed", "reviewing", "reviewed", "waiting", "waiting"]);
    expect(countReviewed(s)).toBe(2);
  });

  it("advances the queue when the agent has checked a clause", () => {
    const s = clauseStatuses(groups, receipt("C2"), true);
    expect(s.get("C2")).toBe("reviewed");
    expect(s.get("C4")).toBe("reviewing");
    expect(s.get("C5")).toBe("waiting");
  });

  it("ignores blocked tool calls and treats injection-flagged clauses as reviewed", () => {
    const blocked = { entries: [{ step: "get_clause", clauseId: "C2", status: "blocked" }] };
    const g = groupScrRows([row("C1", "UNKNOWN", true), row("C2", "UNKNOWN")]);
    const s = clauseStatuses(g, blocked as unknown as PrivacyReceipt, true);
    expect([...s.values()]).toEqual(["reviewed", "reviewing"]);
  });

  it("marks everything reviewed once the analysis is finished", () => {
    const s = clauseStatuses(groups, null, false);
    expect(countReviewed(s)).toBe(5);
  });
});
