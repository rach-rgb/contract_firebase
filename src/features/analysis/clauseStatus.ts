import { WHERE } from "@/core/uiText";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import type { ClauseGroup } from "./clauseView";
import { needsClauseVerification } from "./scrPayload";

export const CLAUSE_STATUS = {
  REVIEWED: "reviewed",
  REVIEWING: "reviewing",
  WAITING: "waiting",
  BLOCKED: "blocked",
} as const;
export type ClauseStatus = (typeof CLAUSE_STATUS)[keyof typeof CLAUSE_STATUS];

export const CLAUSE_STATUS_LABEL: Record<ClauseStatus, string> = {
  reviewed: "Reviewed",
  reviewing: `Reviewing ${WHERE.cloud.sentence}`,
  waiting: "Waiting",
  blocked: "Blocked",
};

/** Clauses the cloud agent has already looked at (a tool call on them completed, not blocked). */
function checkedByAgent(receipt: PrivacyReceipt | null): Set<string> {
  const ids = new Set<string>();
  for (const e of receipt?.entries ?? []) {
    if (e.clauseId && e.status !== "blocked") ids.add(e.clauseId);
  }
  return ids;
}

/**
 * Where each clause stands while the online review runs.
 * - blocked: flagged as a prompt injection, so it is never sent online.
 * - reviewed: the scan on this device already settled it (no HIGH risk, no LOW or unknown
 *   confidence), so nothing more is asked online, or the online AI has already looked at it.
 * - reviewing: the first clause still waiting for the online review.
 * - waiting: the rest of the queue, in document order.
 * The online AI reads every clause in one request, so "reviewing" marks the queue head, not a
 * measured position.
 */
export function clauseStatuses(
  groups: readonly ClauseGroup[],
  receipt: PrivacyReceipt | null,
  inProgress: boolean,
): Map<string, ClauseStatus> {
  const checked = checkedByAgent(receipt);
  const statuses = new Map<string, ClauseStatus>();
  let head = true;
  for (const g of groups) {
    if (inProgress && g.rows.some((r) => r.injectionFlag)) {
      statuses.set(g.clauseId, CLAUSE_STATUS.BLOCKED);
    } else if (!inProgress || checked.has(g.clauseId) || !needsClauseVerification(g.rows)) {
      statuses.set(g.clauseId, CLAUSE_STATUS.REVIEWED);
    } else {
      statuses.set(g.clauseId, head ? CLAUSE_STATUS.REVIEWING : CLAUSE_STATUS.WAITING);
      head = false;
    }
  }
  return statuses;
}

/** Clauses reviewed so far, out of those that can be reviewed (blocked clauses are not counted). */
export function reviewProgress(statuses: ReadonlyMap<string, ClauseStatus>): {
  done: number;
  total: number;
} {
  let done = 0;
  let total = 0;
  for (const s of statuses.values()) {
    if (s === CLAUSE_STATUS.BLOCKED) continue;
    total++;
    if (s === CLAUSE_STATUS.REVIEWED) done++;
  }
  return { done, total };
}
