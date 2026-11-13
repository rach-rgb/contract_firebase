import { describe, expect, it } from "vitest";
import { chunkText } from "../../src/lib/chunk";

describe("chunkText", () => {
  it("returns no chunks for empty input", () => {
    expect(chunkText("  \n\n  ", 100)).toEqual([]);
  });

  it("packs small paragraphs into a single chunk", () => {
    expect(chunkText("a\n\nb\n\nc", 100)).toEqual(["a\n\nb\n\nc"]);
  });

  it("starts a new chunk when maxChars would be exceeded", () => {
    expect(chunkText("aaaa\n\nbbbb\n\ncccc", 10)).toEqual(["aaaa\n\nbbbb", "cccc"]);
  });

  it("never emits a chunk longer than maxChars", () => {
    const long = "x".repeat(95);
    const sentences = "First sentence. Second sentence. Third sentence.";
    for (const chunk of chunkText(`${long}\n\n${sentences}`, 20)) {
      expect(chunk.length).toBeLessThanOrEqual(20);
    }
  });

  it("loses no content when splitting long paragraphs", () => {
    const text = "One. Two. Three. Four. Five. Six.";
    const joined = chunkText(text, 12).join("").replace(/\s/g, "");
    expect(joined).toBe(text.replace(/\s/g, ""));
  });
});
