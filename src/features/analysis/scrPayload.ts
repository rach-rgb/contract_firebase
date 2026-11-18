import type { ScrClause } from "@/core/clauses";
import type { PrivacyMode } from "@/core/gatekeeper";
import { NO_ISSUE, UNKNOWN_CONFIDENCE, type Perspective } from "@/core/enums";

/** Largest first-turn SCR payload the Gatekeeper lets through; above it nothing is sent. */
export const MAX_SCR_PAYLOAD_BYTES = 16384;

const utf8 = new TextEncoder();

function payload(
  scrClauses: readonly ScrClause[],
  mode: PrivacyMode,
  perspective: Perspective,
  compact: boolean,
): string {
  return JSON.stringify({
    perspective,
    mode,
    ...(compact
      ? {
          compact:
            "Clauses with no finding list only clauseId and clauseType (plus confidence when UNKNOWN).",
        }
      : {}),
    clauses: scrClauses.map((c) =>
      compact && c.issueCode === NO_ISSUE
        ? {
            clauseId: c.clauseId,
            clauseType: c.clauseType,
            ...(c.confidence === UNKNOWN_CONFIDENCE ? { confidence: c.confidence } : {}),
          }
        : {
            clauseId: c.clauseId,
            ...(mode === "strict" ? {} : { heading: c.heading }),
            clauseType: c.clauseType,
            issueCode: c.issueCode,
            severity: c.severity,
            confidence: c.confidence,
            injectionFlag: c.injectionFlag,
          },
    ),
  });
}

/**
 * The first message of the cloud review: SCR metadata only, never clause text. Strict mode also
 * leaves out the (masked) headings. A long contract whose full SCR would pass the limit lists
 * its clauses with no finding in short form, so the review still runs.
 */
export function buildScrPayload(
  scrClauses: readonly ScrClause[],
  mode: PrivacyMode,
  perspective: Perspective,
): string {
  const full = payload(scrClauses, mode, perspective, false);
  if (utf8.encode(full).length <= MAX_SCR_PAYLOAD_BYTES) return full;
  return payload(scrClauses, mode, perspective, true);
}

/** Whether any clause in the SCR carries a HIGH risk or LOW/UNKNOWN confidence that warrants verification. */
export function needsClauseVerification(scrClauses: readonly ScrClause[]): boolean {
  return scrClauses.some(
    (c) => c.severity === "HIGH" || c.confidence === "LOW" || c.confidence === UNKNOWN_CONFIDENCE,
  );
}
