import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock("../../src/lib/firebase", () => ({ maskModel: { generateContent } }));

const { maskText, restore } = await import("../../src/lib/mask");

function modelReturns(entities: { type: string; text: string }[]) {
  generateContent.mockResolvedValue({ response: { text: () => JSON.stringify({ entities }) } });
}

describe("maskText", () => {
  beforeEach(() => {
    generateContent.mockReset();
  });

  it("masks regex-detected values (email, phone) without calling entities", async () => {
    modelReturns([]);
    const raw = "Contact kim@example.com or 010-1234-5678.";
    const { maskedText, map } = await maskText(raw);
    expect(maskedText).not.toContain("kim@example.com");
    expect(maskedText).not.toContain("010-1234-5678");
    expect([...map.values()]).toEqual(expect.arrayContaining(["kim@example.com", "010-1234-5678"]));
  });

  it("records type and detection source for each placeholder", async () => {
    modelReturns([{ type: "PARTY", text: "Acme Corp" }]);
    const { items } = await maskText("Acme Corp, kim@example.com");
    expect(items.get("[PARTY_1]")).toEqual({ type: "PARTY", source: "model" });
    expect(items.get("[CONTACT_1]")).toEqual({ type: "CONTACT", source: "pattern" });
  });

  it("masks entities returned by the on-device model", async () => {
    modelReturns([{ type: "PARTY", text: "Acme Corp" }]);
    const { maskedText, map } = await maskText("Acme Corp signs with Acme Corp.");
    expect(maskedText).toBe("[PARTY_1] signs with [PARTY_1].");
    expect(map.get("[PARTY_1]")).toBe("Acme Corp");
  });

  it("drops hallucinated entities that are not in the text", async () => {
    modelReturns([{ type: "PARTY", text: "Ghost Inc" }]);
    const { maskedText, map } = await maskText("Plain text.");
    expect(maskedText).toBe("Plain text.");
    expect(map.size).toBe(0);
  });

  it("aborts instead of passing unmasked text when the model fails", async () => {
    generateContent.mockImplementation(async () => {
      throw new Error("on-device unavailable");
    });
    let message = "";
    try {
      await maskText("Secret text.");
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toBe("on-device unavailable");
  });
});

describe("restore", () => {
  it("replaces known placeholders and leaves unknown ones", () => {
    const map = new Map([["[PARTY_1]", "Acme Corp"]]);
    expect(restore("[PARTY_1] and [PERSON_9]", map)).toBe("Acme Corp and [PERSON_9]");
  });
});
