import { describe, expect, it } from "vitest";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import { privacyFacts } from "@/features/analysis/privacyFacts";

const receipt = (over: Partial<PrivacyReceipt>): PrivacyReceipt => ({
  mode: "standard",
  totalBytesSent: 800,
  totalCanaryHits: 0,
  clausesSent: 0,
  totalClauses: 5,
  entries: [],
  ...over,
});

describe("privacyFacts", () => {
  it("shows the mode and a cloud review location", () => {
    expect(privacyFacts(receipt({ mode: "strict", inferenceSource: "IN_CLOUD" }))).toEqual([
      { label: "Sharing mode", value: "Strict: clause summaries only" },
      { label: "Reviewed on", value: "Gemini in the cloud" },
    ]);
  });

  it("shows the device when Gemini Nano answered", () => {
    expect(privacyFacts(receipt({ inferenceSource: "ON_DEVICE" }))[1].value).toBe(
      "This device (Gemini Nano)",
    );
  });
});
