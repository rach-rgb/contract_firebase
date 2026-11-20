import { describe, expect, it } from "vitest";
import { addEntry, buildEntry, maskTitle } from "@/core/historyEntry";
import type { Analysis, MaskResult } from "@/core/types";
import { entry } from "./historyFixtures";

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

  it("preserves inferenceSource when the analysis ran on-device via the hybrid path", () => {
    const e = buildEntry(
      { source: "cloud", inferenceSource: "ON_DEVICE", risks: [] },
      { maskedText: "", map: new Map(), items: new Map() },
      { id: "y", fileName: "nda.txt", contractType: "nda", date: "2026-11-20" },
    );
    expect(e.inferenceSource).toBe("ON_DEVICE");
  });
});

describe("addEntry", () => {
  it("puts the entry first and replaces one with the same id", () => {
    const out = addEntry([entry(1), entry(2)], { ...entry(2), title: "Again" });
    expect(out.map((e) => e.id)).toEqual(["id2", "id1"]);
    expect(out[0].title).toBe("Again");
  });
});
