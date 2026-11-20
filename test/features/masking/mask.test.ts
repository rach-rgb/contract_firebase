import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock("@/infra/firebase", () => ({ maskModel: { generateContent } }));

const { maskText } = await import("@/features/masking/mask");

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
    modelReturns([{ type: "PERSON", text: "Jane Doe" }]);
    const { items } = await maskText("Acme Corp, Jane Doe, kim@example.com");
    expect(items.get("[PARTY_1]")).toEqual({ type: "PARTY", source: "pattern" });
    expect(items.get("[PERSON_1]")).toEqual({ type: "PERSON", source: "model" });
    expect(items.get("[CONTACT_1]")).toEqual({ type: "CONTACT", source: "pattern" });
  });

  it("masks entities returned by the on-device model", async () => {
    modelReturns([{ type: "PROJECT", text: "Project Helios" }]);
    const { maskedText, map } = await maskText("Project Helios is shared with Project Helios.");
    expect(maskedText).toBe("[PROJECT_1] is shared with [PROJECT_1].");
    expect(map.get("[PROJECT_1]")).toBe("Project Helios");
  });

  it("drops hallucinated entities that are not in the text", async () => {
    modelReturns([{ type: "PARTY", text: "Ghost Inc" }]);
    const { maskedText, map } = await maskText("Plain text.");
    expect(maskedText).toBe("Plain text.");
    expect(map.size).toBe(0);
  });

  it("aborts instead of passing unmasked text when the model fails twice", async () => {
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
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("retries a chunk once when the model returns broken JSON", async () => {
    generateContent
      .mockResolvedValueOnce({ response: { text: () => '{"entities": [' } })
      .mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify({ entities: [{ type: "PROJECT", text: "Project Helios" }] }),
        },
      });
    const { maskedText } = await maskText("Project Helios is confidential.");
    expect(maskedText).toBe("[PROJECT_1] is confidential.");
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("stops sending chunks to the model once the run is cancelled", async () => {
    // Two paragraphs of ~3,500 characters do not fit one chunk, so there are two chunks.
    const paragraph = "word ".repeat(700).trim();
    let cancelled = false;
    generateContent.mockImplementation(async () => {
      cancelled = true; // the user leaves while the first chunk is being read
      return { response: { text: () => JSON.stringify({ entities: [] }) } };
    });
    await expect(
      maskText(`${paragraph}\n\n${paragraph}`, { isCancelled: () => cancelled }),
    ).rejects.toThrow("cancelled");
    expect(generateContent).toHaveBeenCalledOnce();
  });

  it("drops model entities that contain an existing placeholder so tokens are never nested", async () => {
    modelReturns([{ type: "OTHER", text: "with [PARTY_1]" }]);
    const { maskedText, map } = await maskText("Agreement with Acme Corp for review.");
    expect(maskedText).toBe("Agreement with [PARTY_1] for review.");
    expect(map.get("[PARTY_1]")).toBe("Acme Corp");
    expect(map.size).toBe(1);
  });
});
