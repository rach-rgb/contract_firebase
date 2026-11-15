import { injectionPatterns } from "@/infra/config";
import type { InjectionFlag } from "@/core/types";

const PARAGRAPH_BREAK = /\n\s*\n/;
const RULES = injectionPatterns.patterns.map((p) => ({
  name: p.name,
  re: new RegExp(p.pattern, p.flags),
}));

/**
 * Find phrases that instruct a model ("ignore all previous instructions"), paragraph by
 * paragraph. Runs in the browser; the text itself is never put in a flag.
 */
export function detectInjections(raw: string): InjectionFlag[] {
  const flags: InjectionFlag[] = [];
  raw.split(PARAGRAPH_BREAK).forEach((paragraph, i) => {
    for (const rule of RULES) {
      if (rule.re.test(paragraph)) flags.push({ paragraph: i + 1, pattern: rule.name });
      rule.re.lastIndex = 0;
    }
  });
  return flags;
}

/** Message for the user when analysis is stopped because of flags. */
export function injectionNotice(flags: readonly InjectionFlag[]): { title: string; hint: string } {
  const paragraphs = [...new Set(flags.map((f) => f.paragraph))].join(", ");
  return {
    title: "Analysis stopped: this document contains text that tries to instruct an AI model.",
    hint: `Found in paragraph ${paragraphs}. Nothing was sent anywhere. Read those paragraphs yourself and ask the sender about them before using this document.`,
  };
}
