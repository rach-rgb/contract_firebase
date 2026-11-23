import { DOC_CLAUSE_ID, type ScrClause } from "@/core/clauses";
import {
  ANY_CLAUSE_ISSUE,
  INJECTION_ISSUE,
  NO_ISSUE,
  NO_SEVERITY,
  SEVERITIES,
  type Perspective,
  type Severity,
  DEFAULT_CONTRACT_TYPE,
} from "@/core/enums";
import type { PrivacyReceiptEntry } from "@/core/gatekeeper";
import { getContractPack } from "@/core/packs";
import type { Risk, RiskEvidence } from "@/core/types";
import type { CheckAnswer } from "./agentTools";
import { issueDescription, playbookPosition, playbookTexts } from "./playbook";

const SEVERITY_RANK = Object.fromEntries(SEVERITIES.map((s, i) => [s, i])) as Record<
  Severity,
  number
>;
// A model "issue" sharing this much of its wording with a playbook line is treated as a copy.
const ECHO_OVERLAP = 0.8;

export interface ReviewCheck {
  risks: Risk[];
  /** Cloud claims dropped: unknown clause or issue, duplicate, or an issue it could not see. */
  rejected: number;
  /** On-device findings the cloud left out or replaced, added back. */
  restored: number;
  /** Findings added or raised because the device answered YES to a check (see `checkFindings`). */
  confirmed: number;
}

interface Claim {
  clauseId: string;
  issueCode: string;
  severity: Severity;
  issue: string;
  suggestion?: string;
  evidence?: unknown;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function parseClaim(raw: unknown, severities: ReadonlySet<string>): Claim | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const severity = str(item.severity).toUpperCase();
  if (!severities.has(severity)) return null;
  return {
    clauseId: str(item.clauseId),
    issueCode: str(item.issueCode),
    severity: severity as Severity,
    issue: str(item.issue),
    suggestion: str(item.suggestion) || undefined,
    evidence: item.evidence,
  };
}

/** Verify claimed evidence against tool calls actually logged in the receipt; else "SCR". */
export function verifyEvidenceAgainstReceipt(
  claimed: unknown,
  clauseId: string,
  entries: PrivacyReceiptEntry[],
): RiskEvidence {
  const val = String(claimed ?? "SCR");
  if (val === "ask_device") {
    const ok = entries.some(
      (e) => e.step === "ask_device" && e.status === "local-only" && e.clauseId === clauseId,
    );
    return ok ? "ask_device" : "SCR";
  }
  if (val === "get_clause") {
    const ok = entries.some(
      (e) => e.step === "get_clause" && e.status === "sent" && e.clauseId === clauseId,
    );
    return ok ? "get_clause" : "SCR";
  }
  return "SCR";
}

/** Clauses whose content the review actually looked at: masked text sent, or checked on-device. */
function inspectedClauses(entries: PrivacyReceiptEntry[]): Set<string> {
  const ids = entries
    .filter(
      (e) =>
        (e.step === "get_clause" && e.status === "sent") ||
        (e.step === "ask_device" && e.status === "local-only"),
    )
    .map((e) => e.clauseId)
    .filter((id): id is string => Boolean(id));
  return new Set(ids);
}

/** Whether a clause of this type (and injection flag) can carry `issueCode`. */
export function fitsClause(
  clause: Pick<ScrClause, "clauseType" | "injectionFlag">,
  issueCode: string,
  contractType = DEFAULT_CONTRACT_TYPE,
): boolean {
  if (issueCode === ANY_CLAUSE_ISSUE) return true;
  if (issueCode === INJECTION_ISSUE) return clause.injectionFlag;
  const allowed = getContractPack(contractType).issuesByClauseType[clause.clauseType];
  return !allowed || allowed.includes(issueCode);
}

const hasFinding = (c: ScrClause) => c.severity !== NO_SEVERITY && c.issueCode !== NO_ISSUE;

const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter(Boolean),
  );

/** True when the text is (nearly) a playbook line for the issue: a remedy, not a description. */
export function echoesPlaybook(
  issue: string,
  issueCode: string,
  contractType = DEFAULT_CONTRACT_TYPE,
): boolean {
  const a = words(issue);
  return playbookTexts(issueCode, contractType).some((line) => {
    const b = words(line);
    const shared = [...a].filter((w) => b.has(w)).length;
    return shared / Math.max(a.size, b.size, 1) >= ECHO_OVERLAP;
  });
}

/** The on-device finding of a clause as a risk, worded from the ContractPack and its playbook. */
export function localRisk(
  clause: ScrClause,
  perspective: Perspective,
  contractType = DEFAULT_CONTRACT_TYPE,
): Risk {
  return {
    clauseId: clause.clauseId,
    issueCode: clause.issueCode,
    clauseRef: clause.heading,
    severity: clause.severity as Severity,
    issue: issueDescription(clause.issueCode, contractType),
    suggestion: playbookPosition(clause.issueCode, perspective, contractType),
    evidence: "SCR",
  };
}

/**
 * Check a cloud review against the on-device SCR. Code decides, the model only adds:
 * - a claim on an unknown clause or issue, or a duplicate, is rejected;
 * - a claim that differs from the clause's on-device issue is kept only when that clause was
 *   actually inspected (masked text sent or checked on-device) and the issue fits its type;
 * - severity never drops below the on-device finding, and findings the model left out come back;
 * - a YES the device gave to a check that names an issue (`checkFindings`) adds that issue to the
 *   clause, or raises its severity, whatever the cloud wrote: the answer is local and trusted;
 * - clause names come from the local heading, never from the model.
 */
export function verifyReview(
  rawRisks: unknown,
  ctx: {
    scrClauses: ScrClause[];
    perspective: Perspective;
    entries: PrivacyReceiptEntry[];
    checkAnswers?: readonly CheckAnswer[];
    contractType?: string;
  },
): ReviewCheck {
  const contractType = ctx.contractType ?? DEFAULT_CONTRACT_TYPE;
  const pack = getContractPack(contractType);
  const issueCodes = new Set<string>(pack.issueCodes);
  const severities = new Set<string>(SEVERITIES);

  // A clause can have several SCR rows (one per finding).
  const rowsByClause = new Map<string, ScrClause[]>();
  for (const row of ctx.scrClauses) {
    rowsByClause.set(row.clauseId, [...(rowsByClause.get(row.clauseId) ?? []), row]);
  }
  const order = new Map([...rowsByClause.keys()].map((id, i) => [id, i]));
  const inspected = inspectedClauses(ctx.entries);
  const kept = new Map<string, Risk>();
  let rejected = 0;

  for (const raw of Array.isArray(rawRisks) ? rawRisks : []) {
    const claim = parseClaim(raw, severities);
    const rows = claim ? rowsByClause.get(claim.clauseId) : undefined;
    const key = claim ? `${claim.clauseId}|${claim.issueCode}` : "";
    if (!claim || !rows || !issueCodes.has(claim.issueCode) || kept.has(key)) {
      rejected++;
      continue;
    }
    const local = rows.find((r) => hasFinding(r) && r.issueCode === claim.issueCode);
    const canAdd =
      inspected.has(claim.clauseId) &&
      rows.some((r) => fitsClause(r, claim.issueCode, contractType));
    if (!local && !canAdd) {
      rejected++;
      continue;
    }
    const floor = local ? (local.severity as Severity) : claim.severity;
    const severity = SEVERITY_RANK[claim.severity] <= SEVERITY_RANK[floor] ? claim.severity : floor;
    kept.set(key, {
      clauseId: claim.clauseId,
      issueCode: claim.issueCode,
      clauseRef: rows[0].heading,
      severity,
      issue:
        claim.issue && !echoesPlaybook(claim.issue, claim.issueCode, contractType)
          ? claim.issue
          : issueDescription(claim.issueCode, contractType),
      suggestion:
        playbookPosition(claim.issueCode, ctx.perspective, contractType) ?? claim.suggestion,
      evidence: verifyEvidenceAgainstReceipt(claim.evidence, claim.clauseId, ctx.entries),
    });
  }

  const confirmed = applyCheckAnswers(kept, rowsByClause, ctx.checkAnswers ?? [], {
    perspective: ctx.perspective,
    contractType,
  });

  let restored = 0;
  for (const clause of ctx.scrClauses) {
    const key = `${clause.clauseId}|${clause.issueCode}`;
    if (hasFinding(clause) && !kept.has(key)) {
      kept.set(key, localRisk(clause, ctx.perspective, contractType));
      restored++;
    }
  }

  // Avoid showing the same issue twice when a specific clause already carries what a whole-doc check flagged.
  const clauseIssues = new Set(
    [...kept.values()]
      .filter((r) => r.clauseId && r.clauseId !== DOC_CLAUSE_ID && r.issueCode)
      .map((r) => r.issueCode),
  );
  for (const [key, risk] of kept) {
    if (risk.clauseId === DOC_CLAUSE_ID && risk.issueCode && clauseIssues.has(risk.issueCode)) {
      kept.delete(key);
    }
  }

  const risks = [...kept.values()].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      (order.get(a.clauseId ?? "") ?? 0) - (order.get(b.clauseId ?? "") ?? 0),
  );
  return { risks, rejected, restored, confirmed };
}

/**
 * Add or raise a risk for each YES the device gave to a check that names an issue. The issue must
 * fit the clause's type, so a stray YES on an unrelated clause changes nothing. Returns how many
 * risks changed.
 */
function applyCheckAnswers(
  kept: Map<string, Risk>,
  rowsByClause: ReadonlyMap<string, ScrClause[]>,
  answers: readonly CheckAnswer[],
  ctx: { perspective: Perspective; contractType: string },
): number {
  const pack = getContractPack(ctx.contractType);
  let changed = 0;
  for (const { clauseId, checkId, answer } of answers) {
    const finding = answer === "YES" ? pack.checkFindings?.[checkId] : undefined;
    const rows = rowsByClause.get(clauseId);
    if (!finding || !rows || !(SEVERITIES as readonly string[]).includes(finding.severity))
      continue;
    if (!rows.some((r) => fitsClause(r, finding.issueCode, ctx.contractType))) continue;

    const key = `${clauseId}|${finding.issueCode}`;
    const severity = finding.severity as Severity;
    const local = rows.find((r) => hasFinding(r) && r.issueCode === finding.issueCode);
    const current =
      kept.get(key) ??
      (local
        ? localRisk(local, ctx.perspective, ctx.contractType)
        : {
            clauseId,
            issueCode: finding.issueCode,
            clauseRef: rows[0].heading,
            severity,
            issue: issueDescription(finding.issueCode, ctx.contractType),
            suggestion: playbookPosition(finding.issueCode, ctx.perspective, ctx.contractType),
            evidence: "SCR" as RiskEvidence,
          });
    const next: Risk = {
      ...current,
      severity:
        SEVERITY_RANK[severity] < SEVERITY_RANK[current.severity] ? severity : current.severity,
      evidence: "ask_device",
    };
    if (!kept.has(key) || next.severity !== current.severity || current.evidence !== "ask_device") {
      changed++;
    }
    kept.set(key, next);
  }
  return changed;
}
