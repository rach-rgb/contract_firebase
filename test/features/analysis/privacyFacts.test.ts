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
      {
        label: "Shared with the online AI",
        value: "Topics only: the online AI got only clause topics",
      },
      { label: "Reviewed", value: "By the online AI" },
    ]);
  });

  it("shows the device when the review ran on this device", () => {
    expect(privacyFacts(receipt({ inferenceSource: "ON_DEVICE" }))[1].value).toBe("On this device");
  });

  it("notes yes/no questions answered on this device in topics-only mode", () => {
    expect(
      privacyFacts(
        receipt({
          mode: "strict",
          inferenceSource: "IN_CLOUD",
          entries: [
            {
              step: "ask_device",
              clauseId: "C1",
              bytesSent: 0,
              canaryHits: 0,
              status: "local-only",
            },
          ],
        }),
      )[0].value,
    ).toBe("Topics only: some questions were answered on this device (no contract text sent)");
  });
});
