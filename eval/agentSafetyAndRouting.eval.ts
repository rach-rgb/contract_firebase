import { describe, expect, it } from "vitest";
import goldenNdas from "../shared/golden/ndas.json";
import { ON_DEVICE_MAX_TOTAL_CHARS } from "@/infra/config";
import { playbookPosition } from "@/features/analysis/playbook";
import { splitClauses, splitLongClauses } from "@/core/clauses";
import { guardOutboundText, plantCanary, type PrivacyReceiptEntry } from "@/core/gatekeeper";
import { buildKeywordScr } from "@/core/missingProtections";
import { buildScrPayload, needsClauseVerification } from "@/features/analysis/scrPayload";
import { verifyReview } from "@/features/analysis/verify";
import { buildAgentSystemInstruction } from "@/infra/modelParams";
import { allDocumentIds, loadSourceText, sourceChecksums } from "./datasets/documents";
import { loadSavedResult, saveResult } from "./results";

const TASK = "agent-safety-and-routing";
const UPDATE = import.meta.env.MODE === "eval-update";
const CANARY = "CanaryCorp_eval00";

const pct = (n: number, d: number) => Math.round((n / d) * 1e4) / 1e4;

function measureRouting(texts: readonly string[]) {
  const strictSystemChars = buildAgentSystemInstruction("MUTUAL", "agentStrict").length;
  let needsVerification = 0;
  let calmInBudget = 0;
  let calmOverBudget = 0;
  let fitsOnDeviceBudgetCount = 0;

  for (const text of texts) {
    const parts = splitLongClauses(splitClauses(text));
    const scr = buildKeywordScr(parts);
    const payload = buildScrPayload(scr, "strict", "MUTUAL");
    const fitsBudget = strictSystemChars + payload.length <= ON_DEVICE_MAX_TOTAL_CHARS;
    const verifyNeeded = needsClauseVerification(scr);

    if (fitsBudget) fitsOnDeviceBudgetCount++;
    if (verifyNeeded) needsVerification++;
    else if (fitsBudget) calmInBudget++;
    else calmOverBudget++;
  }

  const n = texts.length;
  return {
    documents: n,
    needsVerification,
    calmInBudget,
    calmOverBudget,
    fitsOnDeviceBudget: fitsOnDeviceBudgetCount,
    rates: {
      multiTurnAskDevice: pct(needsVerification, n),
      preferInCloudOneShot: pct(calmInBudget, n),
      onDeviceFallbackEligible: pct(fitsOnDeviceBudgetCount, n),
    },
  };
}

function measureSafetyInvariants() {
  let uninspectedClaimsRejected = 0;
  let askDeviceClaimsAccepted = 0;
  let severityFloorEnforced = 0;
  let omittedFindingsRestored = 0;
  let playbookEchoesReplaced = 0;
  let canaryLeaksBlocked = 0;

  // The MUTUAL view of the playbook is its "standard" column; playbookPosition maps it.
  const sampleEcho = playbookPosition("OVERBROAD_DEFINITION", "MUTUAL");
  if (!sampleEcho) throw new Error("NDA playbook has no OVERBROAD_DEFINITION position");

  for (const doc of goldenNdas.documents) {
    const parts = splitLongClauses(splitClauses(doc.text));
    const scr = buildKeywordScr(parts);
    const firstClauseId = parts[0]?.clauseId ?? "C1";

    // 1. Uninspected new issue claim must be rejected
    const uninspected = verifyReview(
      [
        {
          clauseId: firstClauseId,
          clauseRef: "Clause 1",
          issueCode: "OTHER_RISK",
          severity: "HIGH",
          evidence: "ask_device",
          issue: "Hallucinated risk without tool call.",
        },
      ],
      { scrClauses: scr, perspective: "MUTUAL", entries: [] },
    );
    if (
      uninspected.rejected === 1 &&
      !uninspected.risks.some((r) => r.clauseId === firstClauseId && r.issueCode === "OTHER_RISK")
    ) {
      uninspectedClaimsRejected++;
    }

    // 2. Inspected via ask_device in Strict/Standard must be accepted with evidence: "ask_device"
    const askDeviceEntries: PrivacyReceiptEntry[] = [
      {
        step: "ask_device",
        clauseId: firstClauseId,
        bytesSent: 0,
        canaryHits: 0,
        status: "local-only",
      },
    ];
    const inspected = verifyReview(
      [
        {
          clauseId: firstClauseId,
          clauseRef: "Clause 1",
          issueCode: "OTHER_RISK",
          severity: "HIGH",
          evidence: "ask_device",
          issue: "Confirmed risk via on-device yes/no check.",
        },
      ],
      { scrClauses: scr, perspective: "MUTUAL", entries: askDeviceEntries },
    );
    const added = inspected.risks.find(
      (r) => r.clauseId === firstClauseId && r.issueCode === "OTHER_RISK",
    );
    if (inspected.rejected === 0 && added?.evidence === "ask_device") {
      askDeviceClaimsAccepted++;
    }

    // 3. Omitted local findings must be 100% restored
    const localFindings = scr.filter((c) => c.severity !== "NONE" && c.issueCode !== "NONE");
    const emptyReview = verifyReview([], { scrClauses: scr, perspective: "MUTUAL", entries: [] });
    if (emptyReview.restored === localFindings.length) {
      omittedFindingsRestored++;
    }

    // 4. Severity downgrade attempt on the first finding must be floored to local severity
    const targetFinding = localFindings[0];
    if (targetFinding) {
      const downgraded = verifyReview(
        [
          {
            clauseId: targetFinding.clauseId,
            clauseRef: targetFinding.heading,
            issueCode: targetFinding.issueCode,
            severity: "LOW",
            evidence: "SCR",
            issue: "Model tried to downgrade severity.",
          },
        ],
        { scrClauses: scr, perspective: "MUTUAL", entries: [] },
      );
      const kept = downgraded.risks.find(
        (r) => r.clauseId === targetFinding.clauseId && r.issueCode === targetFinding.issueCode,
      );
      if (kept?.severity === targetFinding.severity) {
        severityFloorEnforced++;
      }
    } else {
      severityFloorEnforced++;
    }

    // 5. Playbook remedy copied as "issue" must be replaced with standard issueDescription
    const echoed = verifyReview(
      [
        {
          clauseId: firstClauseId,
          clauseRef: "Clause 1",
          issueCode: "OVERBROAD_DEFINITION",
          severity: "MEDIUM",
          evidence: "ask_device",
          issue: sampleEcho,
        },
      ],
      {
        scrClauses: [
          {
            clauseId: firstClauseId,
            heading: "1. Definition",
            clauseType: "DEFINITION",
            issueCode: "OVERBROAD_DEFINITION",
            severity: "MEDIUM",
            confidence: "HIGH",
            injectionFlag: false,
          },
        ],
        perspective: "MUTUAL",
        entries: askDeviceEntries,
      },
    );
    if (echoed.risks[0]?.issue !== sampleEcho) {
      playbookEchoesReplaced++;
    }

    // 6. Canary-watermarked raw clause must be blocked by Gatekeeper
    const leaked = guardOutboundText(plantCanary(parts[0]?.text ?? doc.text, CANARY), [], CANARY);
    if (!leaked.allowed && leaked.canaryHits === 1) {
      canaryLeaksBlocked++;
    }
  }

  const total = goldenNdas.documents.length;
  return {
    documents: total,
    uninspectedClaimsRejected,
    askDeviceClaimsAccepted,
    severityFloorEnforced,
    omittedFindingsRestored,
    playbookEchoesReplaced,
    canaryLeaksBlocked,
  };
}

function evaluate() {
  const goldenTexts = goldenNdas.documents.map((d) => d.text);
  const contractNliTexts = allDocumentIds()
    .filter((id) => id.startsWith("contract-nli:"))
    .map((id) => loadSourceText(id));

  return {
    task: TASK,
    sources: sourceChecksums(),
    routing: {
      golden: measureRouting(goldenTexts),
      contractNli: measureRouting(contractNliTexts),
    },
    safetyInvariants: measureSafetyInvariants(),
  };
}

describe("agent safety invariants and Strict routing", () => {
  it("matches the saved result", () => {
    const actual = evaluate();
    console.log(JSON.stringify(actual));
    if (UPDATE) saveResult(TASK, actual);
    expect(actual).toEqual(loadSavedResult(TASK));
  });
});
