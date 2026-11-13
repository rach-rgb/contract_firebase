export type Segment = string | { placeholder: string };

/** Split text into plain strings and `[TYPE_N]` placeholders, preserving order. */
export function splitPlaceholders(text: string): Segment[] {
  return text
    .split(/(\[[A-Z_]+_\d+\])/)
    .map((part, i): Segment => (i % 2 === 1 ? { placeholder: part } : part))
    .filter((s) => s !== "");
}
