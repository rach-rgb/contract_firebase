import { describe, expect, it } from "vitest";
import { itemsToText, joinPages, needsOcr, normalizeText } from "@/features/upload/pdfText";

describe("itemsToText", () => {
  it("joins items and honors end-of-line flags", () => {
    const text = itemsToText([
      { str: "1. Confidential " },
      { str: "Information", hasEOL: true },
      { str: "shall remain secret." },
    ]);
    expect(text).toBe("1. Confidential Information\nshall remain secret.");
  });

  it("ignores marked-content items without text", () => {
    expect(itemsToText([{}, { str: "Hello" }, { hasEOL: true }])).toBe("Hello");
  });
});

describe("normalizeText", () => {
  it("repairs hyphenated line breaks", () => {
    expect(normalizeText("confi-\ndential")).toBe("confidential");
  });

  it("keeps real hyphens before capitals or digits", () => {
    expect(normalizeText("Smith-\nJones")).toBe("Smith-\nJones");
  });

  it("collapses spaces and blank lines but keeps paragraphs", () => {
    expect(normalizeText("a   b\r\n\r\n\r\n\r\nc  ")).toBe("a b\n\nc");
  });
});

describe("needsOcr", () => {
  it("flags pages with almost no text", () => {
    expect(needsOcr("  \n 3 ", 20)).toBe(true);
    expect(needsOcr("This Agreement is made between the parties.", 20)).toBe(false);
  });
});

describe("joinPages", () => {
  it("separates pages with a blank line and drops empty pages", () => {
    expect(joinPages(["page one", "", "  page two  "])).toBe("page one\n\npage two");
  });
});
