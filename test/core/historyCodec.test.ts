import { describe, expect, it } from "vitest";
import { HISTORY_VALUE_BUDGET, decodeHistory, encodeHistory } from "@/core/historyCodec";
import { HISTORY_CAP } from "@/core/historyEntry";
import type { HistoryEntry } from "@/core/types";
import { entry } from "./historyFixtures";

describe("history cookie encoding", () => {
  it("round-trips a small history", () => {
    const short = (i: number): HistoryEntry => ({
      ...entry(i, 2),
      ...(i === 1 ? { inferenceSource: "ON_DEVICE" as const } : {}),
      findings: [
        { severity: "HIGH", clauseRef: "§1", issue: "Issue", suggestion: "Fix" },
        { severity: "LOW", issue: "Minor" },
      ],
    });
    const list = [short(1), short(2)];
    expect(decodeHistory(encodeHistory(list))).toEqual(list);
  });

  it("always fits the cookie budget and keeps the newest entries", () => {
    const list = Array.from({ length: 12 }, (_, i) => entry(i));
    const value = encodeHistory(list);
    expect(value.length).toBeLessThanOrEqual(HISTORY_VALUE_BUDGET);
    const back = decodeHistory(value);
    expect(back.length).toBeLessThanOrEqual(HISTORY_CAP);
    expect(back.length).toBeGreaterThanOrEqual(4);
    expect(back[0].id).toBe("id0");
    expect(back[0].counts).toEqual({ HIGH: 2, MEDIUM: 3, LOW: 1 });
  });

  it("keeps the highest-severity findings when trimming", () => {
    const [first] = decodeHistory(encodeHistory([entry(1, 8)]));
    expect(first.findings.length).toBeLessThan(8);
    expect(first.findings[0].severity).toBe("HIGH");
  });

  it("returns an empty history for corrupt values", () => {
    expect(decodeHistory(undefined)).toEqual([]);
    expect(decodeHistory("garbage")).toEqual([]);
    expect(decodeHistory("2%5B%5B1%5D%5D")).toEqual([]);
    expect(decodeHistory("2%7B")).toEqual([]);
  });
});
