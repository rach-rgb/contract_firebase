import { createClassifyModel } from "@/infra/firebase";
import { generate, type GenerateResult, type Generator } from "@/infra/modelCalls";
import { buildClassifyParams, buildClassifyPrompt } from "@/infra/modelParams";
import type { ScrClause } from "@/core/clauses";
import {
  CONFIDENCES,
  NO_ISSUE,
  NO_SEVERITY,
  SEVERITIES,
  UNKNOWN_CONFIDENCE,
  DEFAULT_CONTRACT_TYPE,
} from "@/core/enums";
import { classifiableClauseTypes, classifiableIssueCodes, getContractPack } from "@/core/packs";
import { fitsClause } from "./verify";

const MAX_NANO_CLASSIFY_CLAUSES = 6;

interface NanoClauseUpdate {
  clauseId?: unknown;
  clauseType?: unknown;
  issueCode?: unknown;
  severity?: unknown;
  confidence?: unknown;
}

/**
 * Refine UNKNOWN-confidence SCR clauses (not yet judged) using the on-device classifyModel. A clause
 * the model already judged, even with LOW confidence, is not sent again.
 * Only the rows sent to Nano can change, and only to an issue that fits the clause type, so a
 * keyword finding is never overwritten. Never alters injectionFlag and fails silently back to
 * keyword SCR if Nano errors.
 */
export async function classifyLowConfidenceClauses(
  scrClauses: ScrClause[],
  maskedClauses: Map<string, string>,
  deviceReady: boolean,
  model?: Generator<GenerateResult>,
  contractType = DEFAULT_CONTRACT_TYPE,
): Promise<ScrClause[]> {
  if (!deviceReady) return scrClauses;

  const lowClauses = scrClauses
    .filter((c) => c.confidence === UNKNOWN_CONFIDENCE && !c.injectionFlag)
    .slice(0, MAX_NANO_CLASSIFY_CLAUSES);
  if (lowClauses.length === 0) return scrClauses;
  const activeModel = model ?? createClassifyModel(contractType);

  const pack = getContractPack(contractType);
  const validTypes = new Set(classifiableClauseTypes(pack));
  const validIssues = new Set(classifiableIssueCodes(pack));
  const validSevs = new Set<string>([...SEVERITIES, NO_SEVERITY]);
  const validConfs = new Set<string>(CONFIDENCES);

  const payload = lowClauses
    .map((c) => `[${c.clauseId}] ${maskedClauses.get(c.clauseId) ?? c.heading}`.slice(0, 600))
    .join("\n\n");

  try {
    const res = await generate(
      "classify",
      activeModel,
      buildClassifyPrompt(payload, contractType),
      buildClassifyParams(contractType),
    );
    const parsed = JSON.parse(res.response.text()) as { clauses?: NanoClauseUpdate[] };
    if (!Array.isArray(parsed.clauses)) return scrClauses;

    const byId = new Map<string, NanoClauseUpdate>();
    for (const item of parsed.clauses) {
      if (item && typeof item.clauseId === "string") {
        byId.set(item.clauseId, item);
      }
    }

    return scrClauses.map((c) => {
      const upd = lowClauses.includes(c) ? byId.get(c.clauseId) : undefined;
      if (!upd) return c;
      // An issue we refuse (unknown, or injection) discards the whole update, not just the code.
      if (typeof upd.issueCode === "string" && !validIssues.has(upd.issueCode)) return c;
      const clauseType =
        typeof upd.clauseType === "string" && validTypes.has(upd.clauseType)
          ? upd.clauseType
          : c.clauseType;
      const issueCode =
        typeof upd.issueCode === "string" && validIssues.has(upd.issueCode)
          ? upd.issueCode
          : c.issueCode;
      const severity =
        typeof upd.severity === "string" && validSevs.has(upd.severity)
          ? (upd.severity as ScrClause["severity"])
          : c.severity;
      const confidence =
        typeof upd.confidence === "string" && validConfs.has(upd.confidence)
          ? (upd.confidence as ScrClause["confidence"])
          : c.confidence;
      if (
        issueCode !== NO_ISSUE &&
        !fitsClause({ clauseType, injectionFlag: false }, issueCode, contractType)
      ) {
        return c;
      }
      return { ...c, clauseType, issueCode, severity, confidence };
    });
  } catch {
    return scrClauses;
  }
}
