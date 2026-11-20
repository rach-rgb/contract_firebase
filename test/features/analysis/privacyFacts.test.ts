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
  it("says only topics were sent when the online AI reviewed in topics-only mode", () => {
    expect(privacyFacts(receipt({ mode: "strict", inferenceSource: "IN_CLOUD" }))).toEqual([
      { label: "Reviewed by", value: "The online AI" },
      {
        label: "Sent to the online AI",
        value: "Clause topics only. The wording of your contract stayed on this device.",
      },
    ]);
  });

  it("counts the clauses whose text was sent in topics-and-text mode", () => {
    const [, sent] = privacyFacts(receipt({ inferenceSource: "IN_CLOUD", clausesSent: 2 }));
    expect(sent.value).toBe(
      "Clause topics, plus the text of 2 of 5 clauses with names, numbers and amounts hidden.",
    );
  });

  it("counts the yes/no answers checked on this device that went online with the topics", () => {
    const answer = (clauseId: string, status: "local-only" | "blocked") => ({
      step: "ask_device",
      clauseId,
      bytesSent: 0,
      canaryHits: 0,
      status,
    });
    const entries = [
      answer("C1", "local-only"),
      answer("C2", "local-only"),
      answer("C3", "blocked"),
    ];
    const [, sent] = privacyFacts(
      receipt({ mode: "strict", inferenceSource: "IN_CLOUD", entries }),
    );
    expect(sent.value).toBe(
      "Clause topics and 2 yes/no answers from checks on this device. The wording of your contract stayed on this device.",
    );
  });

  it("falls back to topics only when no clause text was requested", () => {
    const [, sent] = privacyFacts(receipt({ inferenceSource: "IN_CLOUD" }));
    expect(sent.value).toMatch(/^Clause topics only/);
  });

  it("says nothing was sent when the review ran on this device without sending anything", () => {
    expect(privacyFacts(receipt({ inferenceSource: "ON_DEVICE", totalBytesSent: 0 }))).toEqual([
      { label: "Reviewed by", value: "This device" },
      { label: "Sent to the online AI", value: "Nothing. Your contract stayed on this device." },
    ]);
  });

  it("still reports what was sent when the online AI failed after receiving topics", () => {
    const facts = privacyFacts(receipt({ mode: "strict", inferenceSource: "ON_DEVICE" }));
    expect(facts[0].value).toBe("This device");
    expect(facts[1].value).toMatch(/^Clause topics only/);
  });
});
