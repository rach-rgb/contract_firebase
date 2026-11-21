import { describe, expect, it } from "vitest";
import {
  Masker,
  maskAliases,
  maskByRegex,
  regexMask,
  replaceEntities,
} from "@/features/masking/regexMask";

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

describe("context rules (people, addresses, dates, projects, currency codes)", () => {
  it("hides the name after a label and keeps the label readable", () => {
    const { maskedText, map } = maskByRegex(
      "Kestrel Dynamics, Inc., represented by Dr. Hannah Lin. Attn: Marcus Vance. By: /s/ Jane Q. Roe",
    );
    expect(maskedText).toContain("represented by Dr. [PERSON_1]");
    expect(maskedText).toContain("Attn: [PERSON_2]");
    expect(maskedText).toContain("By: /s/ [PERSON_3]");
    expect([...map.values()]).toEqual(
      expect.arrayContaining(["Hannah Lin", "Marcus Vance", "Jane Q. Roe"]),
    );
  });

  it("does not take job titles or form labels for names", () => {
    const text = "Attn: General Counsel. Attention: Legal Department. Name: Print Name Title: CEO";
    expect(maskByRegex(text).maskedText).toBe(text);
  });

  it("hides US and Korean street addresses with their city, state and ZIP code", () => {
    const { map } = maskByRegex(
      "located at 233 S. Wacker Drive, Chicago, IL 60606 and at 17 Teheran-ro, Gangnam-gu, Seoul.",
    );
    expect([...map.values()]).toEqual([
      "233 S. Wacker Drive, Chicago, IL 60606",
      "17 Teheran-ro, Gangnam-gu, Seoul",
    ]);
  });

  it("hides dates but leaves bare years and durations", () => {
    const { maskedText } = maskByRegex(
      "Signed April 14, 2026 (or 4/14/2026, 2026-04-14). It lasts two (2) years from 2026.",
    );
    expect(maskedText).toBe(
      "Signed [DATE_1] (or [DATE_2], [DATE_3]). It lasts two (2) years from 2026.",
    );
  });

  it("hides joined project code names but not capitalized defined terms", () => {
    const { maskedText } = maskByRegex("Data for ProjectTalon goes to the Project Manager.");
    expect(maskedText).toBe("Data for [PROJECT_1] goes to the Project Manager.");
  });

  it("hides amounts written with a currency code or symbol", () => {
    const { map } = maskByRegex("Pay KRW 300,000,000, €5,000 or 60,000.00 USD.");
    expect([...map.values()]).toEqual(["KRW 300,000,000", "€5,000", "60,000.00 USD"]);
  });
});

describe("maskAliases", () => {
  it("hides a party's defined alias and its name without the legal suffix", () => {
    const masker = new Masker();
    const text =
      'Kestrel Dynamics, Inc. ("Kestrel") and Kestrel Dynamics agree. Kestrel shall pay. Kestrels fly.';
    const masked = maskAliases(regexMask(text, masker), masker);
    expect(masked).toBe(
      '[PARTY_1] ("[PARTY_2]") and [PARTY_3] agree. [PARTY_2] shall pay. Kestrels fly.',
    );
    expect(masker.map.get("[PARTY_2]")).toBe("Kestrel");
    expect(masker.map.get("[PARTY_3]")).toBe("Kestrel Dynamics");
  });

  it("keeps role aliases such as the Company or the Recipient", () => {
    const masker = new Masker();
    const text = 'Northwind Analytics Inc. (the "Recipient") and Acme Corp. ("Company").';
    const masked = maskAliases(regexMask(text, masker), masker);
    expect(masked).toContain('(the "Recipient")');
    expect(masked).toContain('("Company")');
  });
});

describe("initials at a line start", () => {
  it("masks a name that starts with initials on its own line", () => {
    const { maskedText } = maskByRegex("Dear Sir:\nJ.P. Morgan & Co. Incorporated\nNew York");
    expect(maskedText).toContain("[PARTY_1]");
    expect(maskedText).not.toMatch(/J\./);
  });

  it("still treats a lone initial at a line start as a list marker", () => {
    const { maskedText } = maskByRegex("Terms:\nA. Acme Widgets shall pay.");
    expect(maskedText).toContain("A. Acme Widgets shall pay.");
  });
});

describe("public bodies", () => {
  it.each([
    ["Department of Education", "the Department of Education."],
    ["Kansas Department of Labor", "the Kansas Department of Labor (KDOL)"],
    [
      "U.S. Department of Health and Human Services",
      "with the U.S. Department of Health and Human Services requirements",
    ],
  ])("masks %s", (name, sentence) => {
    const { maskedText, map } = maskByRegex(sentence);
    expect([...map.values()]).toEqual([name]);
    expect(maskedText).toContain("[PARTY_1]");
  });

  it("does not take the full stop that ends the sentence", () => {
    const { map } = maskByRegex("It was sent to the Department of Education.");
    expect([...map.values()]).toEqual(["Department of Education"]);
  });

  it.each([
    "The Board of Directors approved it.",
    "This is a State of the art system.",
    "The Office of the Company handles it.",
    "Notice of termination applies.",
  ])("leaves a generic phrase alone: %s", (text) => {
    expect(maskByRegex(text).maskedText).toBe(text);
  });
});
