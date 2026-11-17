import type { PrivacyReceipt } from "@/core/gatekeeper";

/** One sentence on how much of the contract reached Gemini, taken from the Privacy Receipt. */
export function privacyNote(receipt: PrivacyReceipt): string {
  if (receipt.inferenceSource === "ON_DEVICE") {
    return "Reviewed by Gemini Nano on this device. No clause text was sent.";
  }
  if (receipt.totalBytesSent === 0) return "Nothing was sent to Gemini.";
  if (receipt.clausesSent === 0) return "Gemini saw clause tags only. No clause text was sent.";
  return `Masked text of ${receipt.clausesSent} of ${receipt.totalClauses} clauses was sent to Gemini.`;
}
