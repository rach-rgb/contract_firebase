import { describe, expect, it } from "vitest";
import { buildZip, crc32 } from "@/core/zip";

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("buildZip", () => {
  it("stores each file's content and ends with the directory record", () => {
    const zip = buildZip([{ name: "a.md", content: "hello" }]);
    expect(new TextDecoder().decode(zip)).toContain("hello");
    expect(new DataView(zip.buffer, zip.length - 22).getUint16(10, true)).toBe(1);
  });
});
