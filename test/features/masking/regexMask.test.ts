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
      "Between Acme Corp and [CONTACT_1], signed by Acme Corp.",
      [{ type: "PARTY", text: "Acme Corp" }],
      masker,
    );
    expect(out).toBe("Between [PARTY_1] and [CONTACT_1], signed by [PARTY_1].");
  });
});
