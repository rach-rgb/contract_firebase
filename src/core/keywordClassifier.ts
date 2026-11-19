import {
  DEFAULT_CONTRACT_TYPE,
  INJECTION_ISSUE,
  NO_ISSUE,
  NO_SEVERITY,
  UNKNOWN_CONFIDENCE,
} from "@/core/enums";
import { getContractPack } from "@/core/packs";
import type { Clause, ScrClause } from "@/core/clauses";

const GOVERNING_LAW_RE = /governing\s+law|jurisdiction|exclusive\s+venue/;

/**
 * Deterministic local classifier, used when on-device Nano is unavailable (#17). Returns one SCR
 * row per finding (a clause can carry several issues), or one row with issue NONE.
 */
export function classifyClauseByKeywords(
  clause: Clause,
  contractType = DEFAULT_CONTRACT_TYPE,
): ScrClause[] {
  const row = (fields: Omit<ScrClause, "clauseId" | "heading" | "injectionFlag">): ScrClause => ({
    clauseId: clause.clauseId,
    heading: clause.heading,
    injectionFlag: clause.injectionFlag,
    ...fields,
  });
  if (clause.injectionFlag) {
    return [
      row({
        clauseType: "OTHER",
        issueCode: INJECTION_ISSUE,
        severity: "HIGH",
        confidence: "HIGH",
      }),
    ];
  }

  const activeRules = getContractPack(contractType).keywordRules;
  const lower = clause.text.toLowerCase();
  const findings = activeRules
    .filter((r) => r.re.test(lower))
    .map((r) =>
      row({
        clauseType: r.clauseType,
        issueCode: r.issueCode,
        severity: r.severity,
        confidence: "MEDIUM",
      }),
    );
  if (findings.length > 0) return findings;
  if (GOVERNING_LAW_RE.test(lower)) {
    return [
      row({
        clauseType: "GOVERNING_LAW",
        issueCode: NO_ISSUE,
        severity: NO_SEVERITY,
        confidence: "HIGH",
      }),
    ];
  }
  return [
    row({
      clauseType: "OTHER",
      issueCode: NO_ISSUE,
      severity: NO_SEVERITY,
      confidence: UNKNOWN_CONFIDENCE,
    }),
  ];
}
