import type { Clause, ScrClause } from "@/core/clauses";
import { plantCanary } from "@/core/gatekeeper";
import { applyMaskMap, maskClauseHeading } from "@/core/maskMap";

/** True when two clause lists have the same ids and texts, so one's results fit the other. */
export const sameParts = (a: readonly Clause[], b: readonly Clause[]) =>
  a.length === b.length && a.every((c, i) => c.clauseId === b[i].clauseId && c.text === b[i].text);

/** Each clause's text with the mask applied, by clauseId. */
export function maskClauseTexts(
  parts: readonly Clause[],
  map: Map<string, string>,
): Map<string, string> {
  return new Map(parts.map((c) => [c.clauseId, applyMaskMap(c.text, map)]));
}

/**
 * The clause maps the agent's tools read. Raw text carries the canary so the Gatekeeper can
 * detect it if it ever leaves the browser; masked text is what may be sent after the Gatekeeper.
 */
export function buildAgentClauseMaps(
  parts: readonly Clause[],
  map: Map<string, string>,
  canary: string,
): { rawClauses: Map<string, string>; maskedClauses: Map<string, string> } {
  return {
    rawClauses: new Map(parts.map((c) => [c.clauseId, plantCanary(c.text, canary)])),
    maskedClauses: maskClauseTexts(parts, map),
  };
}

/** Mask sensitive values in each SCR row's heading before the SCR is sent anywhere. */
export const maskScrHeadings = (scr: readonly ScrClause[], map: Map<string, string>): ScrClause[] =>
  scr.map((c) => ({ ...c, heading: maskClauseHeading(c.heading, map) }));
