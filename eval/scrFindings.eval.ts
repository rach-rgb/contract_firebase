import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { splitClauses, splitLongClauses } from "@/core/clauses";
import { buildKeywordScr } from "@/core/missingProtections";
import { contractNliSplit, sourceChecksums, type LabeledNda } from "./datasets/documents";
import { binaryMetrics, wilson95 } from "./metrics";
import { loadSavedResult, saveResult } from "./results";

const TASK = "scr-findings";
const UPDATE = import.meta.env.MODE === "eval-update";

const entailed = (d: LabeledNda, k: string) => d.labels[k] === "Entailment";

/**
 * Which on-device finding answers which ContractNLI label. For the whole-document checks the
 * truth is "the contract does not state this protection", so a finding is a claim that it is
 * missing.
 */
const CHECKS: Array<{ issueCode: string; label: string; truth: (d: LabeledNda) => boolean }> = [
  {
    issueCode: "NO_RETURN_OR_DESTRUCTION",
    label: "nda-16 is not Entailment (return or destroy on termination)",
    truth: (d) => !entailed(d, "nda-16"),
  },
  {
    issueCode: "MISSING_EXCLUSIONS",
    label: "neither nda-12 nor nda-13 is Entailment (independent development, third party)",
    truth: (d) => !entailed(d, "nda-12") && !entailed(d, "nda-13"),
  },
  {
    issueCode: "COMPELLED_DISCLOSURE_NO_NOTICE",
    label: "nda-8 is not Entailment (notice before a legally required disclosure)",
    truth: (d) => !entailed(d, "nda-8"),
  },
  {
    issueCode: "NON_SOLICITATION_OVERREACH",
    label: "nda-18 is Entailment (shall not solicit representatives)",
    truth: (d) => entailed(d, "nda-18"),
  },
  {
    issueCode: "OVERBROAD_DEFINITION",
    label: "nda-1 is Contradiction (need not be expressly identified)",
    truth: (d) => d.labels["nda-1"] === "Contradiction",
  },
];

/** Issue codes the app's on-device SCR finds in a document, built the way the app builds it. */
const findingsOf = (text: string) =>
  new Set(
    buildKeywordScr(splitLongClauses(splitClauses(text)))
      .filter((r) => r.issueCode !== "NONE")
      .map((r) => r.issueCode),
  );

function measure(docs: LabeledNda[]) {
  const found = docs.map((d) => findingsOf(d.text));
  const checks = CHECKS.map((c) => {
    const total = { tp: 0, fp: 0, fn: 0, tn: 0 };
    docs.forEach((d, i) => {
      const predicted = found[i].has(c.issueCode);
      const truth = c.truth(d);
      if (predicted && truth) total.tp++;
      else if (predicted) total.fp++;
      else if (truth) total.fn++;
      else total.tn++;
    });
    return {
      issueCode: c.issueCode,
      ...total,
      ...binaryMetrics(total),
      precisionCi95: wilson95(total.tp, total.tp + total.fp),
      recallCi95: wilson95(total.tp, total.tp + total.fn),
    };
  });
  return {
    documents: docs.length,
    documentsWithNoFinding: found.filter((f) => f.size === 0).length,
    // No ContractNLI label for this one: how often it fires.
    injunctionWithoutBond: found.filter((f) => f.has("INJUNCTIVE_RELIEF_NO_BOND")).length,
    checks,
  };
}

const normSha = (s: string) =>
  createHash("sha256").update(s.replace(/\s+/g, " ").trim()).digest("hex");

/**
 * The rules were tuned on train+dev; only test is the reported number. No model, randomness,
 * time or paths.
 */
function evaluate() {
  const tuningDocs = [...contractNliSplit("train"), ...contractNliSplit("dev")];
  const testDocs = contractNliSplit("test");
  const tuningHashes = new Set(tuningDocs.map((d) => normSha(d.text)));
  const seenTest = new Set<string>();
  const dedupTestDocs = testDocs.filter((d) => {
    const h = normSha(d.text);
    if (tuningHashes.has(h) || seenTest.has(h)) return false;
    seenTest.add(h);
    return true;
  });

  return {
    task: TASK,
    sources: sourceChecksums(),
    truth: Object.fromEntries(CHECKS.map((c) => [c.issueCode, c.label])),
    tuning: measure(tuningDocs),
    test: measure(testDocs),
    testDeduplicated: measure(dedupTestDocs),
  };
}

describe("on-device SCR findings vs ContractNLI labels", () => {
  it(UPDATE ? "saves the result" : "matches the saved result", () => {
    const result = evaluate();
    console.log(JSON.stringify(result.test));
    if (UPDATE) saveResult(TASK, result);
    else expect(result).toEqual(loadSavedResult(TASK));
  });
});
