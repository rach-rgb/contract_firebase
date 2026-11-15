import type { PrivacyReceipt } from "@/core/gatekeeper";

export type ClauseCloudKind = "sent" | "blocked" | "local" | "meta" | "pending" | "none";

export interface ClauseCloudStatus {
  label: string;
  kind: ClauseCloudKind;
}

/** Derive per-clause cloud exposure solely from the PrivacyReceipt (never from model claims). */
export function deriveClauseCloudStatus(
  clauseId: string,
  receipt: PrivacyReceipt | null,
): ClauseCloudStatus {
  if (!receipt) return { label: "Pending", kind: "pending" };

  const initialScr = receipt.entries.find((e) => e.step === "initial_scr");
  if (!initialScr) return { label: "Pending", kind: "pending" };

  const hasFallback = receipt.entries.some((e) => e.step === "cloud_fallback");
  if (initialScr.status === "blocked" || (hasFallback && receipt.totalBytesSent === 0)) {
    return { label: "Nothing was sent", kind: "none" };
  }

  const getClauseEntries = receipt.entries.filter(
    (e) => e.step === "get_clause" && e.clauseId === clauseId,
  );
  if (getClauseEntries.some((e) => e.status === "sent")) {
    return { label: "Masked text sent", kind: "sent" };
  }
  if (getClauseEntries.some((e) => e.status === "blocked")) {
    return { label: "Blocked by Gatekeeper", kind: "blocked" };
  }

  if (receipt.entries.some((e) => e.step === "ask_device" && e.clauseId === clauseId)) {
    return { label: "Checked on-device (local-only)", kind: "local" };
  }

  return { label: "Metadata only", kind: "meta" };
}
