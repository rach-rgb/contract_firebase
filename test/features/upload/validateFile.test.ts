import { describe, expect, it } from "vitest";
import { validateFile } from "@/features/upload/validateFile";

const limits = { maxBytes: 1024, pdf: { maxBytes: 4096 } } as Parameters<typeof validateFile>[1];

describe("validateFile", () => {
  it("accepts .txt and .pdf (case-insensitive)", () => {
    expect(validateFile({ name: "a.TXT", size: 10 }, limits)).toEqual({ ok: true, kind: "txt" });
    expect(validateFile({ name: "a.pdf", size: 10 }, limits)).toEqual({ ok: true, kind: "pdf" });
  });

  it("rejects other extensions", () => {
    const r = validateFile({ name: "a.docx", size: 10 }, limits);
    expect(r.ok).toBe(false);
  });

  it("applies the per-type size limit", () => {
    expect(validateFile({ name: "a.txt", size: 2048 }, limits).ok).toBe(false);
    expect(validateFile({ name: "a.pdf", size: 2048 }, limits).ok).toBe(true);
    expect(validateFile({ name: "a.pdf", size: 8192 }, limits).ok).toBe(false);
  });
});
