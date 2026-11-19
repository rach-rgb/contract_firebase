import { describe, expect, it } from "vitest";
import { applyMaskMap, maskClauseHeading } from "@/core/maskMap";
import { splitClauses } from "@/core/clauses";

describe("applyMaskMap & maskClauseHeading", () => {
  it("preserves clause alignment and applies user-edited placeholders including headings", () => {
    const rawClause = "1. Obligations of Acme Robotics\nAcme Robotics shall pay $500,000.";
    const map = new Map<string, string>([
      ["[PARTY_1]", "Acme Robotics"],
      ["[AMOUNT_1]", "$500,000"],
    ]);

    const masked = applyMaskMap(rawClause, map);
    expect(masked).toBe("1. Obligations of [PARTY_1]\n[PARTY_1] shall pay [AMOUNT_1].");
    expect(maskClauseHeading("1. Obligations of Acme Robotics", map)).toBe(
      "1. Obligations of [PARTY_1]",
    );
  });
});
