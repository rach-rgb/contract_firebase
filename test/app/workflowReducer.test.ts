import { describe, expect, it } from "vitest";
import {
  NO_PROGRESS,
  flowReducer,
  initialFlow,
  type FlowAction,
  type FlowState,
} from "@/app/workflowReducer";
import type { ScrClause } from "@/core/clauses";
import type { NdaGateResult } from "@/core/contractGate";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import type { Analysis, HistoryEntry, MaskResult } from "@/core/types";

const masked = { maskedText: "x" } as unknown as MaskResult;
const entry = { id: "e" } as unknown as HistoryEntry;
const analysis = { risks: [], source: "cloud" } as unknown as Analysis;
const run = (actions: FlowAction[], from: FlowState = initialFlow) =>
  actions.reduce(flowReducer, from);

describe("flowReducer", () => {
  it("walks mask -> review -> analyze -> result", () => {
    expect(run([{ type: "maskStart" }]).stage).toBe("masking");
    const review = run([{ type: "maskStart" }, { type: "maskDone", masked }]);
    expect(review).toMatchObject({ stage: "review", masked });
    const done = run([{ type: "analyzeStart" }, { type: "analyzeDone", analysis, entry }], review);
    expect(done).toMatchObject({ stage: "result", analysis, masked });
  });

  it("clears the previous error and progress when a run starts", () => {
    const failed = run([
      { type: "maskProgress", progress: { done: 1, total: 2 } },
      { type: "fail", stage: "upload", error: { title: "boom" } },
    ]);
    expect(failed).toMatchObject({ stage: "upload", error: { title: "boom" } });
    const again = run([{ type: "maskStart" }], failed);
    expect(again).toMatchObject({ stage: "masking", error: null, maskProgress: NO_PROGRESS });
  });

  it("returns to review with an error when analysis fails", () => {
    const state = run([
      { type: "maskDone", masked },
      { type: "analyzeStart" },
      { type: "fallingBack" },
      { type: "fail", stage: "review", error: { title: "Analysis failed." } },
    ]);
    expect(state).toMatchObject({ stage: "review", masked, error: { title: "Analysis failed." } });
  });

  it("resets fallback state when a new analysis starts", () => {
    const state = run([
      { type: "fallingBack" },
      { type: "fallbackProgress", progress: { done: 2, total: 3 } },
      { type: "analyzeStart" },
    ]);
    expect(state).toMatchObject({ fallingBack: false, fallbackProgress: NO_PROGRESS });
  });

  it("drops raw text, mapping and results when leaving", () => {
    const state = run([
      { type: "maskDone", masked },
      { type: "analyzeDone", analysis, entry },
      { type: "leave", next: "home" },
    ]);
    expect(state).toMatchObject({ stage: "home", masked: null, analysis: null, error: null });
  });

  it("shows the SCR result while the cloud review runs, then finishes it", () => {
    const scrClauses = [{ clauseId: "C1" }] as unknown as ScrClause[];
    const receipt = { mode: "strict", entries: [] } as unknown as PrivacyReceipt;
    const pending = run([
      { type: "maskDone", masked },
      { type: "analyzeStart" },
      { type: "scrReady", scrClauses, analysis },
      { type: "receipt", receipt },
    ]);
    expect(pending).toMatchObject({ stage: "result", scrClauses, receipt, cloudPending: true });
    const done = run([{ type: "analyzeDone", analysis, entry, receipt }], pending);
    expect(done).toMatchObject({ stage: "result", scrClauses, receipt, cloudPending: false });
  });

  it("stops the pending cloud review when analysis fails", () => {
    const state = run([
      { type: "analyzeStart" },
      { type: "scrReady", scrClauses: [], analysis },
      { type: "fail", stage: "review", error: { title: "Analysis failed." } },
    ]);
    expect(state).toMatchObject({ stage: "review", cloudPending: false });
  });

  it("clears SCR, receipt and the ambiguous gate when a new run starts or the user leaves", () => {
    const gate: NdaGateResult = { status: "ambiguous", score: 2, reasons: [], warnings: [] };
    const asked = run([{ type: "ambiguous", gate }]);
    expect(asked).toMatchObject({ stage: "upload", ambiguousGate: gate });
    expect(run([{ type: "ambiguousClear" }], asked).ambiguousGate).toBeNull();
    expect(run([{ type: "maskStart" }], asked).ambiguousGate).toBeNull();

    const shown = run([
      { type: "scrReady", scrClauses: [{ clauseId: "C1" }] as unknown as ScrClause[], analysis },
      { type: "receipt", receipt: { entries: [] } as unknown as PrivacyReceipt },
    ]);
    for (const next of [{ type: "analyzeStart" }, { type: "leave", next: "home" }] as const) {
      expect(run([next], shown)).toMatchObject({
        scrClauses: [],
        receipt: null,
        cloudPending: false,
      });
    }
  });

  it("keeps the stage when only an error is reported", () => {
    const state = run([
      { type: "stage", stage: "upload" },
      { type: "invalid", error: { title: "bad" } },
    ]);
    expect(state).toMatchObject({ stage: "upload", error: { title: "bad" } });
  });
});
