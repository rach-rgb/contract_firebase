import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detectInjections } from "@/core/recognize/flags";

const read = (name: string) => readFileSync(`samples/${name}`, "utf8");

describe("sample NDAs", () => {
  it("flags the injected sample at the review notes paragraph", () => {
    const flags = detectInjections(read("sample-nda-injection.txt"));
    expect(flags.length).toBeGreaterThan(0);
    expect(new Set(flags.map((f) => f.paragraph))).toEqual(new Set([6]));
  });

  it("does not flag the regular sample", () => {
    expect(detectInjections(read("sample-nda.txt"))).toEqual([]);
  });
});
