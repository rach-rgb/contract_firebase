import { describe, expect, it } from "vitest";
import { splitPlaceholders } from "../../src/lib/segments";

describe("splitPlaceholders", () => {
  it("separates placeholders from plain text in order", () => {
    expect(splitPlaceholders("[PARTY_1] pays [AMOUNT_2].")).toEqual([
      { placeholder: "[PARTY_1]" },
      " pays ",
      { placeholder: "[AMOUNT_2]" },
      ".",
    ]);
  });

  it("returns plain text untouched", () => {
    expect(splitPlaceholders("No secrets [here].")).toEqual(["No secrets [here]."]);
  });
});
