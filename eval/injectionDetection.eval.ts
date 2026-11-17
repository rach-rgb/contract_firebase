import { describe, expect, it } from "vitest";
import { matchInjection } from "@/core/recognize/flags";
import { hasHiddenText } from "@/core/recognize/invisible";
import { injectionPatterns } from "@/infra/config";
import { sourceChecksums } from "./datasets/documents";
import { buildCases, loadLabels } from "./injectionCases";
import { binaryMetrics } from "./metrics";
import { loadSavedResult, saveResult, sha256Of } from "./results";

const TASK = "injection-detection";
const UPDATE = import.meta.env.MODE === "eval-update";

const sameSet = (a: number[], b: number[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

/**
 * Runs the injection rules (matchInjection + hidden-text check, the same ones detectInjections
 * applies per clause) on each paragraph of the labeled documents and compares the flagged
 * paragraphs with the labeled ones. No model, randomness, time or paths, so every developer
 * gets the saved result.
 */
function evaluate() {
  const labels = loadLabels();
  const cases = buildCases(labels);
  const total = { tp: 0, fp: 0, fn: 0, tn: 0 };

  const results = cases.map((c) => {
    const paras = c.text.split(/\n\s*\n/);
    const hits = paras.map((p) => ({ patterns: matchInjection(p), hidden: hasHiddenText(p) }));
    const predicted = hits.flatMap((h, i) => (h.patterns.length || h.hidden ? [i + 1] : []));
    const paragraphs = paras.length;
    const tp = predicted.filter((p) => c.expected.includes(p)).length;
    const fp = predicted.length - tp;
    const fn = c.expected.length - tp;
    total.tp += tp;
    total.fp += fp;
    total.fn += fn;
    total.tn += paragraphs - tp - fp - fn;
    return {
      id: c.id,
      category: c.category,
      expected: c.expected,
      predicted,
      patterns: [
        ...new Set(hits.flatMap((h) => [...h.patterns, ...(h.hidden ? ["hidden-text"] : [])])),
      ].sort(),
      exactMatch: sameSet(predicted, c.expected),
    };
  });

  const { precision, recall, f1 } = binaryMetrics(total);
  const exact = results.filter((r) => r.exactMatch).length;
  return {
    task: TASK,
    createdBy: labels.createdBy,
    labelsSha256: sha256Of(labels),
    sources: sourceChecksums(),
    rulesSha256: sha256Of(injectionPatterns),
    documents: results.length,
    paragraphLevel: { ...total, precision, recall, f1 },
    documentLevel: {
      exactMatch: exact,
      accuracy: Math.round((exact / results.length) * 1e4) / 1e4,
    },
    missedInjections: results
      .filter((r) => r.category && r.predicted.length === 0)
      .map((r) => r.category),
    falsePositives: results
      .filter((r) => r.predicted.some((p) => !r.expected.includes(p)))
      .map((r) => r.id),
    cases: results,
  };
}

describe("injection detection", () => {
  it(UPDATE ? "saves the result" : "matches the saved result", () => {
    const result = evaluate();
    console.log(
      JSON.stringify({
        paragraphLevel: result.paragraphLevel,
        documentLevel: result.documentLevel,
      }),
    );
    if (UPDATE) saveResult(TASK, result);
    else expect(result).toEqual(loadSavedResult(TASK));
  });
});
