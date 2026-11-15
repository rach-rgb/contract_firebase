import { describe, expect, it } from "vitest";
import { cleanInvisible, hasHiddenText } from "@/core/recognize/invisible";

const tag = (s: string) =>
  [...s].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join("");

describe("cleanInvisible", () => {
  it("removes zero-width, soft hyphen, BOM and bidi controls", () => {
    const text = "﻿Ac​me Ro­botics \u202Eabc\u202C";
    expect(cleanInvisible(text)).toBe("Acme Robotics abc");
  });

  it("reveals tag characters as plain ASCII", () => {
    expect(cleanInvisible(`Term${tag(" ok")}`)).toBe("Term ok");
  });

  it("keeps line breaks so clause boundaries stay the same", () => {
    expect(cleanInvisible("1. Term​\n\n2. Notes")).toBe("1. Term\n\n2. Notes");
  });

  it("leaves ordinary English and Korean text unchanged", () => {
    const text = "비밀유지계약서 — Mutual NDA, “quoted” text.";
    expect(cleanInvisible(text)).toBe(text);
  });
});

describe("hasHiddenText", () => {
  it("is true only for tag characters", () => {
    expect(hasHiddenText(`ok${tag("x")}`)).toBe(true);
    expect(hasHiddenText("ok​")).toBe(false);
    expect(hasHiddenText(`ok${tag("x")}`)).toBe(true);
  });
});
