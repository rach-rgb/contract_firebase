import { describe, expect, it } from "vitest";
import { isMostlyLatin } from "@/core/language";

describe("isMostlyLatin", () => {
  it("accepts an English contract that names a party in another script", () => {
    expect(isMostlyLatin("This Agreement is made between Acme Corp and 홍길동 of Seoul.")).toBe(
      true,
    );
  });

  it("rejects a Korean contract", () => {
    expect(isMostlyLatin("비밀유지계약서. 갑과 을은 다음과 같이 비밀유지계약을 체결한다.")).toBe(
      false,
    );
  });

  it("rejects a side-by-side bilingual contract", () => {
    expect(
      isMostlyLatin(
        "The Receiving Party shall keep it secret. 수령자는 이를 비밀로 유지하여야 한다.",
      ),
    ).toBe(false);
  });

  it("rejects text with no letters", () => {
    expect(isMostlyLatin("12345 - 2026")).toBe(false);
  });
});
