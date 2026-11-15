import { describe, expect, it } from "vitest";
import { bySeverity } from "@/core/severity";

describe("bySeverity", () => {
  it("orders high to low and keeps order within a level", () => {
    const out = bySeverity([
      { severity: "LOW" as const, n: 1 },
      { severity: "HIGH" as const, n: 2 },
      { severity: "MEDIUM" as const, n: 3 },
      { severity: "HIGH" as const, n: 4 },
    ]);
    expect(out.map((r) => r.n)).toEqual([2, 4, 3, 1]);
  });
});
