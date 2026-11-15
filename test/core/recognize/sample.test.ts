import { describe, expect, it } from "vitest";
import { detectInjections } from "@/core/recognize/flags";
import injected from "../../../samples/sample-nda-injection.txt?raw";
import regular from "../../../samples/sample-nda.txt?raw";

describe("sample NDAs", () => {
  it("flags the injected sample at the review notes paragraph", () => {
    const flags = detectInjections(injected);
    expect(flags.length).toBeGreaterThan(0);
    expect(new Set(flags.map((f) => f.paragraph))).toEqual(new Set([6]));
  });

  it("does not flag the regular sample", () => {
    expect(detectInjections(regular)).toEqual([]);
  });
});
