import { injectionPatterns } from "@/infra/config";
import type { Clause } from "@/core/clauses";
import type { InjectionFlag } from "@/core/types";
import { cleanInvisible, hasHiddenText } from "./invisible";

const HIDDEN_TEXT = "hidden-text";
// Headings that splitClauses gives text with no heading of its own.
const UNTITLED: Record<string, string> = {
  Preamble: "the opening text",
  Document: "the document",
};
const RULES = injectionPatterns.patterns.map((p) => ({
  name: p.name,
  re: new RegExp(p.pattern, p.flags),
}));

/**
 * Names of the rules an instruction-like phrase in `text` matches ("ignore all previous
 * instructions", role tokens, tool names). Hidden characters are removed and the text is
 * NFKC-normalized first, so "ig​nore" or full-width letters still match.
 */
export function matchInjection(text: string): string[] {
  const probe = cleanInvisible(text).normalize("NFKC");
  const names: string[] = [];
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    if (rule.re.test(probe)) names.push(rule.name);
    rule.re.lastIndex = 0;
  }
  return names;
}

export const isInjected = (text: string): boolean => matchInjection(text).length > 0;

/**
 * Flag clauses that try to instruct a model, or hide text in invisible characters. Runs in the
 * browser on the text as uploaded, before any cleanup or model call.
 */
export function detectInjections(clauses: readonly Clause[]): InjectionFlag[] {
  const flags: InjectionFlag[] = [];
  clauses.forEach((clause, i) => {
    const patterns = matchInjection(clause.text);
    if (hasHiddenText(clause.text)) patterns.push(HIDDEN_TEXT);
    for (const pattern of patterns) {
      flags.push({ clauseId: clause.clauseId, section: sectionLabel(clause, i), pattern });
    }
  });
  return flags;
}

/** Where to look, without repeating the phrase: a heading that itself holds it is not shown. */
function sectionLabel(clause: Clause, index: number): string {
  const untitled = UNTITLED[clause.heading];
  if (untitled) return untitled;
  if (isInjected(clause.heading) || hasHiddenText(clause.heading)) return `part ${index + 1}`;
  return `section “${cleanInvisible(clause.heading)}”`;
}

/** Message for the user when analysis is stopped because of flags. */
export function injectionNotice(flags: readonly InjectionFlag[]): { title: string; hint: string } {
  const sections = [...new Set(flags.map((f) => f.section))].join(", ");
  const hidden = flags.some((f) => f.pattern === HIDDEN_TEXT)
    ? " It also hides text in characters that are invisible on screen but readable by AI models."
    : "";
  return {
    title: "Analysis stopped: this document contains text that tries to instruct an AI model.",
    hint: `Found in ${sections}.${hidden} Nothing was sent anywhere. Read that part yourself and ask the sender about it before using this document.`,
  };
}
