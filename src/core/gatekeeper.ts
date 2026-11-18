import { rules } from "@/infra/config";
import type { CloudFallbackReason } from "./types";
import { PLACEHOLDER_RE } from "./placeholders";

export type PrivacyMode = "strict" | "standard";

export interface PrivacyReceiptEntry {
  step: string;
  clauseId?: string;
  bytesSent: number;
  canaryHits: number;
  status: "sent" | "blocked" | "local-only";
  note?: string;
}

export interface PrivacyReceipt {
  mode: PrivacyMode;
  inferenceSource?: "IN_CLOUD" | "ON_DEVICE";
  totalBytesSent: number;
  totalCanaryHits: number;
  clausesSent: number;
  totalClauses: number;
  fallbackReason?: CloudFallbackReason;
  entries: PrivacyReceiptEntry[];
}

export interface GuardResult {
  allowed: boolean;
  safeText: string;
  bytesSent: number;
  canaryHits: number;
  redactedCount: number;
  reason?: string;
}

const MAX_OUTBOUND_BYTES = 4096;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const URL_RE = /\bhttps?:\/\/[^\s)]+/gi;
// Redact 4+ digit numbers (and hyphenated sequences like 2026-0091), but leave standalone 4-digit
// years (19xx/20xx) intact so clause durations and statutory references stay readable.
const LONG_NUMBER_RE =
  /\b(?:(?:19|20)\d{2}(?:[-–]\d{2,})+|(?!(?:19|20)\d{2}\b)\d{4,}(?:[-–]\d{2,})*)\b/g;
const PARTY_RULES = rules.regexRules
  .filter((r) => r.type === "PARTY")
  .map((r) => new RegExp(r.pattern, r.flags));

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function byteLength(s: string): number {
  return new TextEncoder().encode(s).byteLength;
}

/** Generate a per-session synthetic canary string to detect accidental raw-clause transmission. */
export function createCanary(): string {
  const hex = Math.floor(Math.random() * 0xffffff)
    .toString(16)
    .padStart(6, "0");
  return `CanaryCorp_${hex}`;
}

/** Attach a session canary tripwire to a raw clause entry so any unmasked leak is caught. */
export function plantCanary(rawText: string, canary: string): string {
  return canary ? `${rawText}\n${canary}` : rawText;
}

/** Strip the session canary tripwire before passing raw clause text to the on-device model. */
export function stripCanary(rawText: string, canary: string): string {
  if (!canary) return rawText;
  return rawText.replaceAll(`\n${canary}`, "").replaceAll(canary, "");
}

/**
 * Inspect and re-sanitize outbound text before it leaves the browser.
 * - Blocks immediately if the synthetic canary appears.
 * - Re-masks any leaked known secrets, emails, URLs, 4+ digit numbers, or org names
 *   instead of rejecting (prevents false-positive turn loops).
 */
export function guardOutboundText(
  text: string,
  knownSecrets: Iterable<string>,
  canary: string,
  maxBytes = MAX_OUTBOUND_BYTES,
): GuardResult {
  const canaryHits = text.includes(canary) ? 1 : 0;
  if (canaryHits > 0) {
    return {
      allowed: false,
      safeText: "",
      bytesSent: 0,
      canaryHits,
      redactedCount: 0,
      reason: "Canary token detected in outbound payload",
    };
  }

  let redactedCount = 0;

  // Preserve existing [TYPE_N] placeholders while re-masking any leaked secrets
  const secrets = [...knownSecrets].filter((s) => s.trim().length >= 2);
  let safeText = text;

  if (secrets.length > 0) {
    const alts = secrets.sort((a, b) => b.length - a.length).map(escapeRe);
    const re = new RegExp(`${PLACEHOLDER_RE.source}|(${alts.join("|")})`, "g");
    safeText = safeText.replace(re, (m, hit) => {
      if (!hit) return m;
      redactedCount++;
      return "[REDACTED]";
    });
  }

  const scrub = (pattern: RegExp, label: string) => {
    const combined = new RegExp(`${PLACEHOLDER_RE.source}|(${pattern.source})`, pattern.flags);
    safeText = safeText.replace(combined, (m, hit) => {
      if (!hit) return m;
      redactedCount++;
      return label;
    });
  };

  scrub(EMAIL_RE, "[EMAIL_REDACTED]");
  scrub(URL_RE, "[URL_REDACTED]");
  for (const re of PARTY_RULES) {
    scrub(re, "[PARTY_REDACTED]");
  }
  scrub(LONG_NUMBER_RE, "[NUM_REDACTED]");

  const bytesSent = byteLength(safeText);
  if (bytesSent > maxBytes) {
    return {
      allowed: false,
      safeText: "",
      bytesSent: 0,
      canaryHits: 0,
      redactedCount,
      reason: `Payload exceeds ${maxBytes} bytes limit (${bytesSent} bytes)`,
    };
  }

  return {
    allowed: true,
    safeText,
    bytesSent,
    canaryHits: 0,
    redactedCount,
  };
}
