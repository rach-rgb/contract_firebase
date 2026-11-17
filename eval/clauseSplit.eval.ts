import { describe, expect, it } from "vitest";
import { splitClauses, splitLongClauses } from "@/core/clauses";
import { buildKeywordScr } from "@/core/missingProtections";
import { buildScrPayload, MAX_SCR_PAYLOAD_BYTES } from "@/features/analysis/scrPayload";
import { allDocumentIds, loadSourceText, sourceChecksums } from "./datasets/documents";
import { loadSavedResult, saveResult } from "./results";

const TASK = "clause-split";
const UPDATE = import.meta.env.MODE === "eval-update";
// The Gatekeeper's per-clause limit for get_clause (src/core/gatekeeper.ts).
const GET_CLAUSE_MAX_BYTES = 4096;

const utf8 = new TextEncoder();
const bytes = (s: string) => utf8.encode(s).length;
const pct = (n: number, d: number) => Math.round((n / d) * 1e4) / 1e4;
const at = (sorted: number[], q: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];

/**
 * Splits every ContractNLI NDA the way the app does before the cloud review (splitClauses, then
 * splitLongClauses) and measures what reaches the Gatekeeper: clauses too long for get_clause,
 * and first-turn SCR payloads over the limit. Without a mask map, so cuts are not held back by
 * masked values; the app can only cut less. No model, randomness, time or paths.
 */
function evaluate() {
  const docs = allDocumentIds()
    .filter((id) => id.startsWith("contract-nli:"))
    .map((id) => {
      const parts = splitLongClauses(splitClauses(loadSourceText(id)));
      const sizes = parts.map((c) => bytes(c.text));
      const total = sizes.reduce((a, b) => a + b, 0);
      const scr = buildKeywordScr(parts);
      return {
        id,
        clauses: parts.length,
        oversized: sizes.filter((b) => b > GET_CLAUSE_MAX_BYTES).length,
        largestShare: Math.max(...sizes) / total,
        payloadBytes: bytes(buildScrPayload(scr, "standard", "MUTUAL")),
      };
    });
  const counts = docs.map((d) => d.clauses).sort((a, b) => a - b);
  const payloads = docs.map((d) => d.payloadBytes).sort((a, b) => a - b);
  const n = docs.length;
  return {
    task: TASK,
    sources: sourceChecksums(),
    documents: n,
    clausesPerDocument: { p50: at(counts, 0.5), p90: at(counts, 0.9), max: counts[n - 1] },
    // get_clause is blocked for these clauses, so the cloud cannot read them.
    clausesOverGetClauseLimit: docs.reduce((s, d) => s + d.oversized, 0),
    documentsWithClauseOverGetClauseLimit: docs.filter((d) => d.oversized > 0).length,
    // One clause holding most of the text usually means headings were not found.
    documentsWithOneClauseOver60Percent: docs.filter((d) => d.largestShare > 0.6).length,
    documentsWithTwoOrFewerClauses: docs.filter((d) => d.clauses <= 2).length,
    scrPayloadBytes: { p50: at(payloads, 0.5), p90: at(payloads, 0.9), max: payloads[n - 1] },
    // Over the limit the whole cloud review is skipped.
    documentsOverScrPayloadLimit: docs.filter((d) => d.payloadBytes > MAX_SCR_PAYLOAD_BYTES).length,
    rates: {
      clauseOverGetClauseLimit: pct(docs.filter((d) => d.oversized > 0).length, n),
      overScrPayloadLimit: pct(
        docs.filter((d) => d.payloadBytes > MAX_SCR_PAYLOAD_BYTES).length,
        n,
      ),
    },
  };
}

describe("clause split on real NDAs", () => {
  it(UPDATE ? "saves the result" : "matches the saved result", () => {
    const result = evaluate();
    console.log(JSON.stringify(result));
    if (UPDATE) saveResult(TASK, result);
    else expect(result).toEqual(loadSavedResult(TASK));
  });
});
