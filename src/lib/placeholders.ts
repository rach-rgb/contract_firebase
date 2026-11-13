/** Placeholder syntax shared by masking, review and result screens: `[TYPE_N]`. */
const BODY = String.raw`\[[A-Z_]+_\d+\]`;

/** Global: use with `String.replace` / `matchAll` (each call resets via the String methods). */
export const PLACEHOLDER_RE = new RegExp(BODY, "g");
/** Whole-string check; the brackets are optional so a bare `PARTY_1` is also caught. */
export const PLACEHOLDER_ONLY_RE = /^\[?[A-Z_]+_\d+\]?$/;

export type Segment = string | { placeholder: string };

/** Split text into plain strings and `[TYPE_N]` placeholders, preserving order. */
export function splitPlaceholders(text: string): Segment[] {
  return text
    .split(new RegExp(`(${BODY})`))
    .map((part, i): Segment => (i % 2 === 1 ? { placeholder: part } : part))
    .filter((s) => s !== "");
}

/** Restore original values for display, in the browser only. */
export function restore(text: string, map: ReadonlyMap<string, string>): string {
  return text.replace(PLACEHOLDER_RE, (ph) => map.get(ph) ?? ph);
}
