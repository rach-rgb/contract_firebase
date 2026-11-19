import { describe, expect, it } from "vitest";
import type { ScrClause } from "@/core/clauses";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import { groupScrRows } from "@/features/analysis/clauseView";
import { clauseStatuses, reviewProgress } from "@/features/analysis/clauseStatus";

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

  it("marks clauses settled on this device reviewed, the queue head reviewing, the rest waiting", () => {
    const s = clauseStatuses(groups, null, true);
    expect([...s.values()]).toEqual(["reviewed", "reviewing", "waiting", "waiting", "waiting"]);
    expect(reviewProgress(s)).toEqual({ done: 1, total: 5 });
  });

  it("advances the queue when the agent has checked a clause", () => {
    const s = clauseStatuses(groups, receipt("C2", "C3"), true);
    expect(s.get("C2")).toBe("reviewed");
    expect(s.get("C3")).toBe("reviewed");
    expect(s.get("C4")).toBe("reviewing");
    expect(s.get("C5")).toBe("waiting");
  });

  it("does not count a blocked tool call as a review", () => {
    const blocked = { entries: [{ step: "get_clause", clauseId: "C2", status: "blocked" }] };
    const s = clauseStatuses(groups, blocked as unknown as PrivacyReceipt, true);
    expect(s.get("C2")).toBe("reviewing");
  });

  it("marks prompt-injection clauses blocked and leaves them out of the count", () => {
    const g = groupScrRows([row("C1", "UNKNOWN", true), row("C2", "UNKNOWN")]);
    const s = clauseStatuses(g, null, true);
    expect([...s.values()]).toEqual(["blocked", "reviewing"]);
    expect(reviewProgress(s)).toEqual({ done: 0, total: 1 });
  });

  it("marks everything reviewed once the analysis is finished", () => {
    const s = clauseStatuses(groups, null, false);
    expect(reviewProgress(s)).toEqual({ done: 5, total: 5 });
  });
});
