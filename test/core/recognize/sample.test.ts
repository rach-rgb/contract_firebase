import { describe, expect, it } from "vitest";
import { splitClauses } from "@/core/clauses";
import { detectInjections } from "@/core/recognize/flags";
import { SAMPLE_NDA } from "@/features/upload/sample";
import injected from "../../../samples/sample-nda-injection.txt?raw";
import regular from "../../../samples/sample-nda.txt?raw";

const detect = (text: string) => detectInjections(splitClauses(text));

describe("sample NDAs", () => {
  it("flags the injected sample at the review notes section", () => {
    const flags = detect(injected);
    expect(flags.length).toBeGreaterThan(0);
    expect(new Set(flags.map((f) => f.section))).toEqual(new Set(["section “4. Review Notes”"]));
  });

  it.each([
    ["samples/sample-nda.txt", regular],
    ["built-in sample", SAMPLE_NDA],
  ])("does not flag %s", (_, text) => {
    expect(detect(text)).toEqual([]);
  });
});
