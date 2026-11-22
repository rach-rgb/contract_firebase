import { describe, expect, it } from "vitest";
import { addMask, removeMask, retypeMask } from "@/features/masking/editMask";
import type { MaskResult } from "@/core/types";

const base = (): MaskResult => ({
  maskedText: "[PARTY_1] meets Halden in Oregon. Halden pays [AMOUNT_1].",
  map: new Map([
    ["[PARTY_1]", "Northwind Labs"],
    ["[AMOUNT_1]", "$250,000"],
  ]),
  items: new Map([
    ["[PARTY_1]", { type: "PARTY", source: "model" as const }],
    ["[AMOUNT_1]", { type: "AMOUNT", source: "pattern" as const }],
  ]),
});

describe("addMask", () => {
  it("masks every plain occurrence with a new numbered placeholder", () => {
    const out = addMask(base(), "Halden", "PARTY");
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.count).toBe(2);
    expect(out.result.maskedText).toBe(
      "[PARTY_1] meets [PARTY_2] in Oregon. [PARTY_2] pays [AMOUNT_1].",
    );
    expect(out.result.map.get("[PARTY_2]")).toBe("Halden");
    expect(out.result.items.get("[PARTY_2]")).toEqual({ type: "PARTY", source: "user" });
  });

  it("defaults to the OTHER type", () => {
    const out = addMask(base(), "Oregon");
    expect(out.ok && out.result.items.get("[OTHER_1]")?.type).toBe("OTHER");
  });

  it("does not change the input", () => {
    const input = base();
    addMask(input, "Oregon");
    expect(input.map.size).toBe(2);
    expect(input.maskedText).toContain("Oregon");
  });

  it("does not split inside longer words when masking a short name", () => {
    const input: MaskResult = {
      maskedText: "In Information, Kim meets Kimble.",
      map: new Map(),
      items: new Map(),
    };
    const out = addMask(input, "Kim", "PERSON");
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.count).toBe(1);
    expect(out.result.maskedText).toBe("In Information, [PERSON_1] meets Kimble.");
  });

  it("masks values with leading or trailing punctuation", () => {
    const input: MaskResult = {
      maskedText: "Pay $500,000 to Acme, Inc. today.",
      map: new Map(),
      items: new Map(),
    };
    const out = addMask(input, "$500,000", "AMOUNT");
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.count).toBe(1);
    expect(out.result.maskedText).toBe("Pay [AMOUNT_1] to Acme, Inc. today.");
  });

  it("rejects text that is already masked, missing, or overlaps a placeholder", () => {
    expect(addMask(base(), "Northwind Labs")).toMatchObject({ ok: false });
    expect(addMask(base(), "Nowhere")).toMatchObject({ ok: false });
    expect(addMask(base(), "in [PARTY_1]")).toMatchObject({ ok: false });
    expect(addMask(base(), "H")).toMatchObject({ ok: false });
    expect(addMask(base(), "a\nb")).toMatchObject({ ok: false });
  });
});

describe("removeMask", () => {
  it("restores the original everywhere and forgets the placeholder", () => {
    const out = removeMask(base(), "[AMOUNT_1]");
    expect(out.maskedText).toBe("[PARTY_1] meets Halden in Oregon. Halden pays $250,000.");
    expect(out.map.has("[AMOUNT_1]")).toBe(false);
    expect(out.items.has("[AMOUNT_1]")).toBe(false);
  });

  it("ignores unknown placeholders", () => {
    const input = base();
    expect(removeMask(input, "[PERSON_9]")).toBe(input);
  });
});

describe("retypeMask", () => {
  it("renames the placeholder in text, map and items", () => {
    const out = retypeMask(base(), "[PARTY_1]", "PERSON");
    expect(out.maskedText.startsWith("[PERSON_1] meets")).toBe(true);
    expect(out.map.get("[PERSON_1]")).toBe("Northwind Labs");
    expect(out.items.get("[PERSON_1]")).toEqual({ type: "PERSON", source: "model" });
    expect(out.map.has("[PARTY_1]")).toBe(false);
  });

  it("does nothing when the type is unchanged", () => {
    const input = base();
    expect(retypeMask(input, "[PARTY_1]", "PARTY")).toBe(input);
  });
});
