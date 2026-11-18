import { describe, expect, it } from "vitest";
import type { ScrClause } from "@/core/clauses";
import {
  buildScrPayload,
  MAX_SCR_PAYLOAD_BYTES,
  needsClauseVerification,
} from "@/features/analysis/scrPayload";

const row = (n: number, issueCode = "NONE"): ScrClause => ({
  clauseId: `C${n}`,
  heading: `${n}. A heading that is long enough to take some room in the payload`,
  clauseType: issueCode === "NONE" ? "OTHER" : "REMEDIES",
  issueCode,
  severity: issueCode === "NONE" ? "NONE" : "HIGH",
  confidence: "LOW",
  injectionFlag: false,
});
const bytes = (s: string) => new TextEncoder().encode(s).length;

describe("buildScrPayload", () => {
  it("sends every field and the headings for a normal contract", () => {
    const p = JSON.parse(
      buildScrPayload([row(1), row(2, "EXCESSIVE_LIQUIDATED_DAMAGES")], "standard", "MUTUAL"),
    );
    expect(p.compact).toBeUndefined();
    expect(p.clauses[0]).toMatchObject({
      clauseId: "C1",
      heading: expect.any(String),
      issueCode: "NONE",
    });
  });

  it("leaves out headings in Strict mode", () => {
    const p = JSON.parse(buildScrPayload([row(1)], "strict", "MUTUAL"));
    expect(p.clauses[0].heading).toBeUndefined();
  });

  it("shortens clauses with no finding when the full SCR would pass the limit", () => {
    const rows = [
      row(1, "EXCESSIVE_LIQUIDATED_DAMAGES"),
      ...Array.from({ length: 200 }, (_, i) => row(i + 2)),
    ];
    const text = buildScrPayload(rows, "standard", "MUTUAL");
    expect(bytes(text)).toBeLessThanOrEqual(MAX_SCR_PAYLOAD_BYTES);
    const p = JSON.parse(text);
    expect(p.compact).toBeTruthy();
    expect(p.clauses[0]).toMatchObject({
      clauseId: "C1",
      heading: expect.any(String),
      severity: "HIGH",
    });
    expect(p.clauses[1]).toEqual({ clauseId: "C2", clauseType: "OTHER" });
  });
});

describe("UNKNOWN confidence", () => {
  const unknown: ScrClause = { ...row(1), confidence: "UNKNOWN" };

  it("keeps the confidence of a clause with no finding in the shortened form", () => {
    const rows = [
      row(1, "EXCESSIVE_LIQUIDATED_DAMAGES"),
      unknown,
      ...Array.from({ length: 200 }, (_, i) => row(i + 3)),
    ].map((r, i) => ({ ...r, clauseId: `C${i + 1}` }));
    const p = JSON.parse(buildScrPayload(rows, "standard", "MUTUAL"));
    expect(p.compact).toBeTruthy();
    expect(p.clauses[1]).toEqual({ clauseId: "C2", clauseType: "OTHER", confidence: "UNKNOWN" });
    expect(p.clauses[2]).toEqual({ clauseId: "C3", clauseType: "OTHER" });
  });

  it("needs verification, like LOW confidence", () => {
    expect(needsClauseVerification([unknown])).toBe(true);
    expect(needsClauseVerification([{ ...unknown, confidence: "LOW" }])).toBe(true);
    expect(needsClauseVerification([{ ...unknown, confidence: "MEDIUM" }])).toBe(false);
  });
});
