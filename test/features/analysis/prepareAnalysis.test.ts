import { describe, expect, it } from "vitest";
import type { Clause, ScrClause } from "@/core/clauses";
import {
  buildAgentClauseMaps,
  maskClauseTexts,
  maskScrHeadings,
  sameParts,
} from "@/features/analysis/prepareAnalysis";

const clause = (clauseId: string, text: string, heading = "1. Parties"): Clause => ({
  clauseId,
  heading,
  text,
  injectionFlag: false,
});
const MAP = new Map([["[ORG_1]", "Acme Robotics"]]);

describe("sameParts", () => {
  it("matches only identical ids and texts in the same order", () => {
    const a = [clause("C1", "one"), clause("C2", "two")];
    expect(sameParts(a, [clause("C1", "one"), clause("C2", "two")])).toBe(true);
    expect(sameParts(a, [clause("C1", "one")])).toBe(false);
    expect(sameParts(a, [clause("C1", "one"), clause("C2", "changed")])).toBe(false);
  });
});

describe("maskClauseTexts / buildAgentClauseMaps", () => {
  it("masks each clause by id and keeps raw text with the canary planted", () => {
    const parts = [clause("C1", "Acme Robotics shall pay.")];
    expect(maskClauseTexts(parts, MAP).get("C1")).toBe("[ORG_1] shall pay.");

    const { rawClauses, maskedClauses } = buildAgentClauseMaps(parts, MAP, "CANARY-123");
    expect(maskedClauses.get("C1")).toBe("[ORG_1] shall pay.");
    expect(rawClauses.get("C1")).toContain("Acme Robotics");
    expect(rawClauses.get("C1")).toContain("CANARY-123");
  });
});

describe("maskScrHeadings", () => {
  it("masks the heading of every row without changing other fields", () => {
    const row: ScrClause = {
      clauseId: "C1",
      heading: "1. Obligations of Acme Robotics",
      clauseType: "OTHER",
      issueCode: "NONE",
      severity: "NONE",
      confidence: "UNKNOWN",
      injectionFlag: false,
    };
    const [out] = maskScrHeadings([row], MAP);
    expect(out.heading).toBe("1. Obligations of [ORG_1]");
    expect(out.issueCode).toBe("NONE");
  });
});
