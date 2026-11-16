import { describe, expect, it, vi } from "vitest";
import { classifyLowConfidenceClauses } from "@/features/analysis/classify";
import type { ScrClause } from "@/core/clauses";

vi.mock("@/infra/firebase", () => ({
  classifyModel: { generateContent: vi.fn() },
}));

describe("classifyLowConfidenceClauses", () => {
  const base: ScrClause[] = [
    {
      clauseId: "C1",
      heading: "1. Misc",
      clauseType: "OTHER",
      issueCode: "NONE",
      severity: "NONE",
      confidence: "LOW",
      injectionFlag: false,
    },
    {
      clauseId: "C2",
      heading: "2. Amendment",
      clauseType: "AMENDMENT",
      issueCode: "UNILATERAL_AMENDMENT",
      severity: "HIGH",
      confidence: "HIGH",
      injectionFlag: false,
    },
  ];

  it("updates LOW-confidence clauses with valid Nano classifications", async () => {
    const fakeModel = {
      generateContent: vi.fn().mockResolvedValue({
        response: {
          text: () =>
            JSON.stringify({
              clauses: [
                {
                  clauseId: "C1",
                  clauseType: "REMEDIES",
                  issueCode: "INJUNCTIVE_RELIEF_NO_BOND",
                  severity: "MEDIUM",
                  confidence: "HIGH",
                },
              ],
            }),
        },
      }),
    };

    const out = await classifyLowConfidenceClauses(
      base,
      new Map([["C1", "Party A may obtain an injunction without bond."]]),
      true,
      fakeModel,
    );

    expect(out[0]).toMatchObject({
      clauseId: "C1",
      clauseType: "REMEDIES",
      issueCode: "INJUNCTIVE_RELIEF_NO_BOND",
      severity: "MEDIUM",
      confidence: "HIGH",
    });
    expect(out[1]).toEqual(base[1]);
  });

  it("falls back to keyword SCR when Nano fails or deviceReady is false", async () => {
    const failing1 = { generateContent: vi.fn().mockRejectedValue(new Error("Nano unavailable")) };
    const out1 = await classifyLowConfidenceClauses(base, new Map(), true, failing1);
    expect(out1).toEqual(base);

    const failing2 = { generateContent: vi.fn().mockRejectedValue(new Error("Nano unavailable")) };
    const out2 = await classifyLowConfidenceClauses(base, new Map(), false, failing2);
    expect(out2).toEqual(base);
    expect(failing2.generateContent).not.toHaveBeenCalled();
  });
});
