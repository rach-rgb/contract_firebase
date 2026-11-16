/**
 * Characters that render as nothing but still reach a model: zero-width spaces and joiners,
 * word joiner, BOM, soft hyphen, and bidirectional controls. They can split a phrase so a
 * pattern no longer matches ("ig​nore previous instructions") or hide a name from masking.
 * Contracts here are English or Korean, which never need them.
 */
export const FORMAT_CHARS = /[­​-‍⁠﻿\u202A-\u202E\u2066-\u2069]/g;

/** Unicode tag characters: invisible copies of ASCII used to smuggle hidden instructions. */
const TAG_CHARS = /[\u{E0000}-\u{E007F}]/gu;
const TAG_OFFSET = 0xe0000;
const PRINTABLE_TAG = { min: 0xe0020, max: 0xe007e };

/** True when the text carries hidden tag characters. A contract never needs them. */
export function hasHiddenText(text: string): boolean {
  TAG_CHARS.lastIndex = 0;
  const found = TAG_CHARS.test(text);
  TAG_CHARS.lastIndex = 0;
  return found;
}

/** Decode a tag character back to the ASCII it hides, so nothing stays invisible. */
function revealTag(ch: string): string {
  const cp = ch.codePointAt(0) ?? 0;
  return cp >= PRINTABLE_TAG.min && cp <= PRINTABLE_TAG.max
    ? String.fromCharCode(cp - TAG_OFFSET)
    : "";
}

/**
 * Remove invisible formatting characters and reveal tag characters as plain ASCII. Line breaks
 * are kept, so clause boundaries stay the same.
 */
export function cleanInvisible(text: string): string {
  return text.replace(FORMAT_CHARS, "").replace(TAG_CHARS, revealTag);
}
