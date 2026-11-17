import { describe, expect, it } from "vitest";
import { Masker, maskByRegex, replaceEntities } from "@/features/masking/regexMask";

describe("maskByRegex", () => {
  it("masks emails and phone numbers with pattern placeholders", () => {
    const { maskedText, map, items } = maskByRegex("Email a@b.com or call 010-1234-5678.");
    expect(maskedText).toBe("Email [CONTACT_2] or call [CONTACT_1].");
    expect(map.get("[CONTACT_1]")).toBe("010-1234-5678");
    expect(map.get("[CONTACT_2]")).toBe("a@b.com");
    expect(items.get("[CONTACT_1]")).toEqual({ type: "CONTACT", source: "pattern" });
  });

  it("reuses the same placeholder for repeated values and leaves existing placeholders intact", () => {
    const masker = new Masker();
    masker.placeholderFor("CONTACT", "a@b.com", "pattern");
    const out = replaceEntities(
      "Between Jane Doe and [CONTACT_1], signed by Jane Doe.",
      [{ type: "PERSON", text: "Jane Doe" }],
      masker,
    );
    expect(out).toBe("Between [PERSON_1] and [CONTACT_1], signed by [PERSON_1].");
  });

  it("masks suffixed company names, US phone numbers, and dollar amounts without swallowing preamble words", () => {
    const raw =
      "This Agreement between CENTRACK INTERNATIONAL, INC., Electric City of Illinois L.L.C., and Google Inc pays $250,000 (or US$1.5 million) at (415) 555-0199.";
    const { maskedText, map } = maskByRegex(raw);
    expect(maskedText).toBe(
      "This Agreement between [PARTY_1], [PARTY_2], and [PARTY_3] pays [AMOUNT_1] (or [AMOUNT_2]) at [CONTACT_1].",
    );
    expect(map.get("[PARTY_1]")).toBe("CENTRACK INTERNATIONAL, INC.");
    expect(map.get("[PARTY_2]")).toBe("Electric City of Illinois L.L.C.");
    expect(map.get("[PARTY_3]")).toBe("Google Inc");
    expect(map.get("[AMOUNT_1]")).toBe("$250,000");
    expect(map.get("[AMOUNT_2]")).toBe("US$1.5 million");
    expect(map.get("[CONTACT_1]")).toBe("(415) 555-0199");
  });
});
