/**
 * Contracts are analyzed in English only: the on-device model is created for English input
 * (shared/budgets.json `onDevice.languages`), and the keyword rules, document gates and missing-
 * protection checks match English wording. A document in another script would be hidden badly by
 * the on-device model and judged wrongly by the rules, so it is stopped at upload.
 */

/** Share of letters that must be Latin for a text to count as written in English. */
const LATIN_SHARE = 0.8;

/** True when at least 80% of the letters in `text` are Latin. Korean, Japanese, etc. are not. */
export function isMostlyLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  const latin = letters.filter((ch) => /\p{Script=Latin}/u.test(ch)).length;
  return letters.length > 0 && latin / letters.length >= LATIN_SHARE;
}
