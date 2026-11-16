import { scr, prompts } from "@/infra/config";
import { classifyModel } from "@/infra/firebase";
import { generate, type GenerateResult, type Generator } from "@/infra/modelCalls";
import { classifyParams } from "@/infra/modelParams";
import type { ScrClause } from "@/core/clauses";
import { fitsClause } from "./verify";

// DOCUMENT is for whole-document rows made by code, never a type of a single clause.
const VALID_TYPES = new Set(scr.clauseTypes.filter((t) => t !== "DOCUMENT"));
// Injection is decided by the upload rules, never by a model reading the clause.
const VALID_ISSUES = new Set(
  [...scr.issueCodes, "NONE"].filter((c) => c !== "PROMPT_INJECTION_DETECTED"),
);
const VALID_SEVS = new Set([...scr.severities, "NONE"]);
const VALID_CONFS = new Set(scr.confidences);

const MAX_NANO_CLASSIFY_CLAUSES = 6;

interface NanoClauseUpdate {
  clauseId?: unknown;
  clauseType?: unknown;
  issueCode?: unknown;
  severity?: unknown;
  confidence?: unknown;
}

/**
 * Refine LOW-confidence SCR clauses using the on-device classifyModel.
 * Only the rows sent to Nano can change, and only to an issue that fits the clause type, so a
 * keyword finding is never overwritten. Never alters injectionFlag and fails silently back to
 * keyword SCR if Nano errors.
 */
export async function classifyLowConfidenceClauses(
  scrClauses: ScrClause[],
  maskedClauses: Map<string, string>,
  deviceReady: boolean,
  model: Generator<GenerateResult> = classifyModel,
): Promise<ScrClause[]> {
  if (!deviceReady) return scrClauses;

  const lowClauses = scrClauses
    .filter((c) => c.confidence === "LOW" && !c.injectionFlag)
    .slice(0, MAX_NANO_CLASSIFY_CLAUSES);
  if (lowClauses.length === 0) return scrClauses;

  const payload = lowClauses
    .map((c) => `[${c.clauseId}] ${maskedClauses.get(c.clauseId) ?? c.heading}`.slice(0, 600))
    .join("\n\n");

  try {
    const res = await generate(
      "classify",
      model,
      `${prompts.classify}\n\nClauses:\n${payload}`,
      classifyParams,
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
      if (typeof upd.issueCode === "string" && !VALID_ISSUES.has(upd.issueCode)) return c;
      const clauseType =
        typeof upd.clauseType === "string" && VALID_TYPES.has(upd.clauseType)
          ? upd.clauseType
          : c.clauseType;
      const issueCode =
        typeof upd.issueCode === "string" && VALID_ISSUES.has(upd.issueCode)
          ? upd.issueCode
          : c.issueCode;
      const severity =
        typeof upd.severity === "string" && VALID_SEVS.has(upd.severity)
          ? (upd.severity as ScrClause["severity"])
          : c.severity;
      const confidence =
        typeof upd.confidence === "string" && VALID_CONFS.has(upd.confidence)
          ? (upd.confidence as ScrClause["confidence"])
          : c.confidence;
      if (issueCode !== "NONE" && !fitsClause({ clauseType, injectionFlag: false }, issueCode)) {
        return c;
      }
      return { ...c, clauseType, issueCode, severity, confidence };
    });
  } catch {
    return scrClauses;
  }
}
