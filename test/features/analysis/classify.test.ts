import { describe, expect, it, vi } from "vitest";
import { classifyLowConfidenceClauses } from "@/features/analysis/classify";
import type { ScrClause } from "@/core/clauses";

const { mockCreateClassifyModel } = vi.hoisted(() => ({
  mockCreateClassifyModel: vi.fn(),
}));

vi.mock("@/infra/firebase", () => ({
  classifyModel: { generateContent: vi.fn() },
  createClassifyModel: mockCreateClassifyModel,
}));

describe("classifyLowConfidenceClauses", () => {
  const base: ScrClause[] = [
    {
      clauseId: "C1",
      heading: "1. Misc",
      clauseType: "OTHER",
      issueCode: "NONE",
      severity: "NONE",
      confidence: "UNKNOWN",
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

  it("updates UNKNOWN-confidence clauses with valid Nano classifications", async () => {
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

  it("does not send a clause the model already judged, even with LOW confidence", async () => {
    const judged: ScrClause[] = [{ ...base[0], confidence: "LOW" }];
    const model = { generateContent: vi.fn() };
    const out = await classifyLowConfidenceClauses(judged, new Map(), true, model);
    expect(model.generateContent).not.toHaveBeenCalled();
    expect(out).toEqual(judged);
  });

  const nanoSays = (clauses: object[]) => ({
    generateContent: vi.fn().mockResolvedValue({
      response: { text: () => JSON.stringify({ clauses }) },
    }),
  });
  const run = (clauses: object[]) =>
    classifyLowConfidenceClauses(base, new Map([["C1", "Some clause."]]), true, nanoSays(clauses));

  it("never changes a keyword finding that was not sent to Nano", async () => {
    const out = await run([
      {
        clauseId: "C2",
        clauseType: "OTHER",
        issueCode: "NONE",
        severity: "NONE",
        confidence: "HIGH",
      },
    ]);
    expect(out).toEqual(base);
  });

  it("ignores an injection finding from Nano", async () => {
    const out = await run([
      {
        clauseId: "C1",
        clauseType: "OTHER",
        issueCode: "PROMPT_INJECTION_DETECTED",
        severity: "HIGH",
        confidence: "HIGH",
      },
    ]);
    expect(out).toEqual(base);
  });

  it("ignores an issue that does not fit the clause type Nano chose", async () => {
    const out = await run([
      {
        clauseId: "C1",
        clauseType: "GOVERNING_LAW",
        issueCode: "PERPETUAL_SURVIVAL",
        severity: "MEDIUM",
        confidence: "HIGH",
      },
    ]);
    expect(out).toEqual(base);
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

  it("creates a contract-type-specific classify model when none is passed", async () => {
    mockCreateClassifyModel.mockReset();
    mockCreateClassifyModel.mockReturnValue({
      generateContent: vi.fn().mockResolvedValue({
        response: {
          text: () =>
            JSON.stringify({
              clauses: [
                {
                  clauseId: "C1",
                  clauseType: "LIABILITY_CAP",
                  issueCode: "UNCAPPED_LIABILITY",
                  severity: "HIGH",
                  confidence: "HIGH",
                },
              ],
            }),
        },
      }),
    });

    const out = await classifyLowConfidenceClauses(
      base,
      new Map([["C1", "Customer faces unlimited liability for all claims."]]),
      true,
      undefined,
      "msa",
    );

    expect(mockCreateClassifyModel).toHaveBeenCalledWith("msa");
    expect(out[0]).toMatchObject({
      clauseId: "C1",
      clauseType: "LIABILITY_CAP",
      issueCode: "UNCAPPED_LIABILITY",
      severity: "HIGH",
      confidence: "HIGH",
    });
  });
});
