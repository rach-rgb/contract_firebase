import { describe, expect, it } from "vitest";
import { perspectiveLabel, perspectivesFor } from "@/core/labels";

describe("perspective labels", () => {
  it("uses Disclosing/Receiving for NDA and Customer/Provider for MSA", () => {
    expect(perspectivesFor("nda").map((p) => p.label)).toEqual([
      "Mutual",
      "Disclosing",
      "Receiving",
    ]);
    expect(perspectivesFor("msa").map((p) => p.label)).toEqual(["Mutual", "Customer", "Provider"]);
    expect(perspectiveLabel("nda", "DISCLOSING")).toBe("Disclosing");
    expect(perspectiveLabel("msa", "DISCLOSING")).toBe("Customer");
    expect(perspectiveLabel("msa", "RECEIVING")).toBe("Provider");
  });

  it("falls back to NDA perspective labels for unknown contract types", () => {
    expect(perspectiveLabel("unknown", "RECEIVING")).toBe("Receiving");
  });
});
