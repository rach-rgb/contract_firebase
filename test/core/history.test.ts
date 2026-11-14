import { describe, expect, it } from "vitest";
import {
  COOKIE_VALUE_BUDGET,
  HISTORY_CAP,
  addEntry,
  bySeverity,
  buildEntry,
  decodeHistory,
  encodeHistory,
  maskTitle,
} from "@/core/history";
import type { Analysis, HistoryEntry, MaskResult } from "@/core/types";

const entry = (i: number, findings = 6): HistoryEntry => ({
  id: `id${i}`,
  title: `Contract ${i}`,
  contractType: "nda",
  date: "2026-11-1" + (i % 10),
  source: i % 2 ? "cloud" : "on-device",
  maskCount: 9,
  counts: { HIGH: 2, MEDIUM: 3, LOW: 1 },
  summary: "[PARTY_1] and [PARTY_2] exchange information. ".repeat(12),
  findings: Array.from({ length: findings }, (_, k) => ({
    severity: (["HIGH", "MEDIUM", "LOW"] as const)[k % 3],
    clauseRef: `§${k}`,
    issue: "Fixed [AMOUNT_1] damages with no proof of loss, plus a long tail of words. ".repeat(3),
    suggestion: "Replace with actual damages or add a cap. ".repeat(3),
  })),
});

describe("bySeverity", () => {
  it("orders high to low and keeps order within a level", () => {
    const out = bySeverity([
      { severity: "LOW" as const, n: 1 },
      { severity: "HIGH" as const, n: 2 },
      { severity: "MEDIUM" as const, n: 3 },
      { severity: "HIGH" as const, n: 4 },
    ]);
    expect(out.map((r) => r.n)).toEqual([2, 4, 3, 1]);
  });
});

describe("maskTitle", () => {
  const map = new Map([
    ["[PARTY_1]", "Northwind Labs Inc."],
    ["[PROJECT_1]", "Project Lantern"],
  ]);
  it("replaces words that belong to masked values and drops the extension", () => {
    expect(maskTitle("northwind_lantern-nda-v3.pdf", map)).toBe("[PARTY_1]_[PROJECT_1]-nda-v3");
  });
  it("falls back when nothing is left", () => {
    expect(maskTitle(".pdf", map)).toBe("Untitled contract");
  });
});

describe("buildEntry", () => {
  it("keeps placeholders only and sorts findings by severity", () => {
    const analysis: Analysis = {
      source: "cloud",
      summary: "[PARTY_1] summary",
      risks: [
        { severity: "LOW", issue: "a" },
        { severity: "HIGH", issue: "b", clauseRef: "§1", suggestion: "fix" },
      ],
    };
    const masked: MaskResult = {
      maskedText: "[PARTY_1]",
      map: new Map([["[PARTY_1]", "Northwind"]]),
      items: new Map(),
    };
    const e = buildEntry(analysis, masked, {
      id: "x",
      fileName: "Northwind NDA.txt",
      contractType: "nda",
      date: "2026-11-14",
    });
    expect(e.title).toBe("[PARTY_1] NDA");
    expect(e.counts).toEqual({ HIGH: 1, MEDIUM: 0, LOW: 1 });
    expect(e.findings.map((f) => f.severity)).toEqual(["HIGH", "LOW"]);
    expect(JSON.stringify(e)).not.toContain("Northwind");
  });
});

describe("history cookie encoding", () => {
  it("round-trips a small history", () => {
    const short = (i: number): HistoryEntry => ({
      ...entry(i, 2),
      summary: "Short summary",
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
    expect(value.length).toBeLessThanOrEqual(COOKIE_VALUE_BUDGET);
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
    expect(decodeHistory("1%5B%5B1%5D%5D")).toEqual([]);
    expect(decodeHistory("1%7B")).toEqual([]);
  });
});

describe("addEntry", () => {
  it("puts the entry first and replaces one with the same id", () => {
    const out = addEntry([entry(1), entry(2)], { ...entry(2), title: "Again" });
    expect(out.map((e) => e.id)).toEqual(["id2", "id1"]);
    expect(out[0].title).toBe("Again");
  });
});
