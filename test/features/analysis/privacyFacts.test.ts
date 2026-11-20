import { describe, expect, it } from "vitest";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import { EVIDENCE_LABEL, MODE_TEXT } from "@/core/uiText";
import { analysisTrace, privacyFacts } from "@/features/analysis/privacyFacts";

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

describe("analysisTrace", () => {
  it("summarizes topics-only hybrid pipeline steps for judges", () => {
    const items = analysisTrace(
      receipt({
        mode: "strict",
        inferenceSource: "IN_CLOUD",
        totalBytesSent: 320,
        clausesSent: 0,
        entries: [
          { step: "initial_scr", bytesSent: 320, canaryHits: 0, status: "sent" },
          { step: "ask_device", clauseId: "C2", bytesSent: 0, canaryHits: 0, status: "local-only" },
          { step: "verifier", bytesSent: 0, canaryHits: 0, status: "local-only" },
        ],
      }),
    );
    expect(items).toEqual([
      { label: "Mode", value: "Topics only" },
      { label: "Engine", value: "Hybrid (Online Gemini + local Gatekeeper & Verifier)" },
      {
        label: "Pipeline",
        value: "SCR (320 B metadata) → ask_device ×1 (on-device YES/NO) → Local verifier",
      },
      { label: "Outbound budget", value: "320 B total · 0/5 clauses · 0 canary hits" },
    ]);
  });

  it("summarizes Topics + masked text get_clause pipeline steps", () => {
    const items = analysisTrace(
      receipt({
        mode: "standard",
        inferenceSource: "IN_CLOUD",
        totalBytesSent: 900,
        clausesSent: 1,
        entries: [
          { step: "initial_scr", bytesSent: 300, canaryHits: 0, status: "sent" },
          { step: "get_clause", clauseId: "C3", bytesSent: 600, canaryHits: 0, status: "sent" },
        ],
      }),
    );
    expect(items[0]).toEqual({ label: "Mode", value: "Topics + masked text" });
    expect(items[2].value).toBe(
      "SCR (300 B metadata) → get_clause ×1 (600 B masked) → Local verifier",
    );
  });

  it("uses clear three-tier evidence labels and mode names", () => {
    expect(MODE_TEXT.strict.name).toBe("Topics only");
    expect(MODE_TEXT.standard.name).toBe("Topics + masked text");
    expect(EVIDENCE_LABEL).toEqual({
      SCR: "Topic check",
      ask_device: "Checked on this device",
      get_clause: "Checked in masked text",
    });
  });
});
