import { describe, expect, it } from "vitest";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import { privacyNote } from "@/features/analysis/privacyNote";

const receipt = (over: Partial<PrivacyReceipt>): PrivacyReceipt => ({
  mode: "standard",
  totalBytesSent: 800,
  totalCanaryHits: 0,
  clausesSent: 0,
  totalClauses: 5,
  entries: [],
  ...over,
});

describe("privacyNote", () => {
  it("says nothing was sent when no bytes left the device", () => {
    expect(privacyNote(receipt({ totalBytesSent: 0 }))).toBe("Nothing was sent to Gemini.");
  });

  it("says only tags were seen when no clause text was sent", () => {
    expect(privacyNote(receipt({ clausesSent: 0 }))).toBe(
      "Gemini saw clause tags only. No clause text was sent.",
    );
  });

  it("counts the clauses whose masked text was sent", () => {
    expect(privacyNote(receipt({ clausesSent: 2 }))).toBe(
      "Masked text of 2 of 5 clauses was sent to Gemini.",
    );
  });

  it("reports when Gemini Nano on this device answered the review", () => {
    expect(privacyNote(receipt({ inferenceSource: "ON_DEVICE" }))).toBe(
      "Reviewed by Gemini Nano on this device. No clause text was sent.",
    );
  });
});
