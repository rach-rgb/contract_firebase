import { describe, expect, it } from "vitest";
import { canExpandFindings } from "@/features/history/format";

describe("canExpandFindings", () => {
  it("allows expanding when there are more than topCount findings", () => {
    expect(
      canExpandFindings(
        [
          { severity: "LOW", issue: "a" },
          { severity: "LOW", issue: "b" },
        ],
        1,
      ),
    ).toBe(true);
  });

  it("allows expanding 1-3 findings when at least one has a suggestion", () => {
    expect(
      canExpandFindings(
        [
          {
            severity: "HIGH",
            issue: "Unilateral amendment.",
            suggestion: "Require mutual consent.",
          },
        ],
        3,
      ),
    ).toBe(true);
  });

  it("hides expand when within topCount and no finding has a suggestion", () => {
    expect(canExpandFindings([{ severity: "MEDIUM", issue: "Missing exclusions." }], 3)).toBe(
      false,
    );
  });
});
