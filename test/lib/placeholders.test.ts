import { describe, expect, it } from "vitest";
import { restore, splitPlaceholders } from "../../src/lib/placeholders";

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

describe("restore", () => {
  it("replaces known placeholders and leaves unknown ones", () => {
    const map = new Map([["[PARTY_1]", "Acme Corp"]]);
    expect(restore("[PARTY_1] and [PERSON_9]", map)).toBe("Acme Corp and [PERSON_9]");
  });
});
