import { describe, expect, it } from "vitest";
import { parseAnalysis, sortRisks } from "@/features/analysis/analysisParse";

describe("parseAnalysis", () => {
  it("parses a valid response", () => {
    const out = parseAnalysis(
      JSON.stringify({
        summary: "ok",
        risks: [
          { severity: "HIGH", issue: "Unlimited term", clauseRef: "7", suggestion: "Cap it" },
        ],
      }),
    );
    expect(out).toEqual({
      summary: "ok",
      risks: [{ severity: "HIGH", issue: "Unlimited term", clauseRef: "7", suggestion: "Cap it" }],
    });
  });

  it("defaults missing risks to an empty list", () => {
    expect(parseAnalysis('{"summary":"s"}').risks).toEqual([]);
  });

  it("keeps a risk with an unknown severity as LOW and drops malformed ones", () => {
    const out = parseAnalysis(
      JSON.stringify({
        summary: "s",
        risks: [{ severity: "CRITICAL", issue: "x" }, { severity: "HIGH" }, null, "nope"],
      }),
    );
    expect(out.risks).toEqual([{ severity: "LOW", issue: "x" }]);
  });

  it("accepts lowercase severity", () => {
    expect(
      parseAnalysis('{"summary":"s","risks":[{"severity":"medium","issue":"x"}]}').risks[0],
    ).toMatchObject({ severity: "MEDIUM" });
  });

  it("throws when the summary is missing or the JSON is invalid", () => {
    expect(() => parseAnalysis('{"risks":[]}')).toThrow();
    expect(() => parseAnalysis("not json")).toThrow();
  });
});

describe("sortRisks", () => {
  it("orders by severity without mutating the input", () => {
    const input = [
      { severity: "LOW" as const, issue: "a" },
      { severity: "HIGH" as const, issue: "b" },
      { severity: "MEDIUM" as const, issue: "c" },
    ];
    expect(sortRisks(input).map((r) => r.issue)).toEqual(["b", "c", "a"]);
    expect(input[0].issue).toBe("a");
  });
});
