import { UNKNOWN_CONFIDENCE } from "@/core/enums";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import type { ClauseGroup } from "./clauseView";

export const CLAUSE_STATUS = {
  REVIEWED: "reviewed",
  REVIEWING: "reviewing",
  WAITING: "waiting",
} as const;
export type ClauseStatus = (typeof CLAUSE_STATUS)[keyof typeof CLAUSE_STATUS];

export const CLAUSE_STATUS_LABEL: Record<ClauseStatus, string> = {
  reviewed: "Reviewed",
  reviewing: "Reviewing now",
  waiting: "Waiting",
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
 * Whether each clause has been analyzed, whoever did it (rules, on-device model or cloud).
 * - reviewed: a rule or the on-device model already judged it, the agent checked it, or the
 *   analysis is finished.
 * - reviewing: the first clause still in the queue while the analysis runs.
 * - waiting: the rest of the queue, in document order.
 * The cloud reads every clause in one request, so "reviewing" marks the queue head, not a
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
    const judged =
      !inProgress ||
      checked.has(g.clauseId) ||
      g.rows.some((r) => r.confidence !== UNKNOWN_CONFIDENCE || r.injectionFlag);
    if (judged) {
      statuses.set(g.clauseId, CLAUSE_STATUS.REVIEWED);
    } else {
      statuses.set(g.clauseId, head ? CLAUSE_STATUS.REVIEWING : CLAUSE_STATUS.WAITING);
      head = false;
    }
  }
  return statuses;
}

export function countReviewed(statuses: ReadonlyMap<string, ClauseStatus>): number {
  let n = 0;
  for (const s of statuses.values()) if (s === CLAUSE_STATUS.REVIEWED) n++;
  return n;
}
