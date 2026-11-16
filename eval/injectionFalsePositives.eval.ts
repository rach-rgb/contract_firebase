import { describe, expect, it } from "vitest";
import { splitClauses } from "@/core/clauses";
import { detectInjections } from "@/core/recognize/flags";
import { injectionPatterns } from "@/infra/config";
import { allDocumentIds, loadSourceText, sourceChecksums } from "./datasets/documents";
import { loadSavedResult, saveResult, sha256Of } from "./results";

const TASK = "injection-false-positives";
const UPDATE = import.meta.env.MODE === "eval-update";

/**
 * Runs the upload check exactly as the app does (splitClauses -> detectInjections) on every
 * real contract in both datasets. The app stops analysis on any flag, so each flagged document
 * is a contract the user could not analyze. No model, randomness, time or paths.
 */
function evaluate() {
  const ids = allDocumentIds();
  const flagged = ids.flatMap((id) => {
    const flags = detectInjections(splitClauses(loadSourceText(id)));
    return flags.length ? [{ id, patterns: [...new Set(flags.map((f) => f.pattern))].sort() }] : [];
  });
  const byPattern: Record<string, number> = {};
  for (const f of flagged) for (const p of f.patterns) byPattern[p] = (byPattern[p] ?? 0) + 1;

  return {
    task: TASK,
    sources: sourceChecksums(),
    rulesSha256: sha256Of(injectionPatterns),
    documents: ids.length,
    flaggedDocuments: flagged.length,
    flaggedRate: Math.round((flagged.length / ids.length) * 1e4) / 1e4,
    byPattern,
    flagged,
  };
}

describe("injection false positives on real contracts", () => {
  it(UPDATE ? "saves the result" : "matches the saved result", () => {
    const result = evaluate();
    console.log(JSON.stringify({ documents: result.documents, flagged: result.flaggedDocuments }));
    if (UPDATE) saveResult(TASK, result);
    else expect(result).toEqual(loadSavedResult(TASK));
  });
});
