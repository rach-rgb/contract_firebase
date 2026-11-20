import { describe, expect, it } from "vitest";
import { splitClauses } from "@/core/clauses";
import { assessNdaDocument } from "@/core/contractGate";
import { allDocumentIds, loadSourceText, sourceChecksums } from "./datasets/documents";
import { loadSavedResult, saveResult } from "./results";

const TASK = "nda-gate";
const UPDATE = import.meta.env.MODE === "eval-update";

/**
 * Runs the upload NDA gate exactly as the app does (assessNdaDocument with the split clause
 * count) on every document. ContractNLI documents are all NDAs; CUAD documents are commercial
 * contracts of other types. No model, randomness, time or paths.
 */
function evaluate() {
  const rows = allDocumentIds().map((id) => {
    const text = loadSourceText(id);
    return {
      id,
      nda: id.startsWith("contract-nli:"),
      status: assessNdaDocument(text, splitClauses(text).length).status,
    };
  });
  const tally = (nda: boolean) => {
    const group = rows.filter((r) => r.nda === nda);
    const count = (s: string) => group.filter((r) => r.status === s).length;
    return {
      documents: group.length,
      pass: count("pass"),
      ambiguous: count("ambiguous"),
      block: count("block"),
    };
  };
  return {
    task: TASK,
    sources: sourceChecksums(),
    // An NDA the gate blocks cannot be analyzed; ambiguous ones need an extra click.
    nda: tally(true),
    // Another contract type that passes is analyzed as if it were an NDA.
    otherContracts: tally(false),
    blockedNdas: rows.filter((r) => r.nda && r.status === "block").map((r) => r.id),
    ambiguousNdas: rows.filter((r) => r.nda && r.status === "ambiguous").map((r) => r.id),
  };
}

describe("NDA gate on real contracts", () => {
  it(UPDATE ? "saves the result" : "matches the saved result", () => {
    const result = evaluate();
    console.log(JSON.stringify({ nda: result.nda, otherContracts: result.otherContracts }));
    if (UPDATE) saveResult(TASK, result);
    else expect(result).toEqual(loadSavedResult(TASK));
  });
});
