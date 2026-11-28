import { rules } from "@/infra/config";
import { PLACEHOLDER_RE, splitPlaceholders } from "@/core/placeholders";
import type { MaskResult } from "@/core/types";

export const MIN_SELECTION = 2;
export const MAX_SELECTION = 60;

export type EditOutcome =
  | { ok: true; result: MaskResult; count: number; text: string }
  | { ok: false; reason: string };

const quote = (s: string) => `“${s.length > 28 ? `${s.slice(0, 28)}…` : s}”`;

function nextPlaceholder(items: ReadonlyMap<string, unknown>, type: string): string {
  let max = 0;
  for (const ph of items.keys()) {
    const m = new RegExp(`^\\[${type}_(\\d+)\\]$`).exec(ph);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return rules.placeholderFormat.replace("{TYPE}", type).replace("{N}", String(max + 1));
}

const WORD_CHAR_START = /^[\p{L}\p{N}]/u;
const WORD_CHAR_END = /[\p{L}\p{N}]$/u;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function buildMatchRegex(value: string): RegExp {
  const prefix = WORD_CHAR_START.test(value) ? String.raw`(?<![\p{L}\p{N}])` : "";
  const suffix = WORD_CHAR_END.test(value) ? String.raw`(?![\p{L}\p{N}])` : "";
  return new RegExp(`${prefix}${escapeRe(value)}${suffix}`, "gu");
}

/** Mask every whole occurrence of `text`. Text already inside a placeholder is left alone. */
export function addMask(result: MaskResult, text: string, type = "OTHER"): EditOutcome {
  const value = text.trim();
  if (value.length < MIN_SELECTION)
    return { ok: false, reason: `Select at least ${MIN_SELECTION} characters.` };
  if (value.length > MAX_SELECTION)
    return { ok: false, reason: `Select ${MAX_SELECTION} characters or fewer.` };
  if (/\n/.test(value)) return { ok: false, reason: "Select text within one line." };
  if (new RegExp(PLACEHOLDER_RE.source).test(value))
    return { ok: false, reason: "That overlaps a masked value. Select plain text only." };
  if ([...result.map.values()].includes(value))
    return { ok: false, reason: `${quote(value)} is already masked.` };

  const placeholder = nextPlaceholder(result.items, type);
  const re = buildMatchRegex(value);
  let count = 0;
  const maskedText = splitPlaceholders(result.maskedText)
    .map((seg) => {
      if (typeof seg !== "string") return seg.placeholder;
      return seg.replace(re, () => {
        count++;
        return placeholder;
      });
    })
    .join("");
  if (count === 0)
    return {
      ok: false,
      reason: `${quote(value)} isn’t in the unmasked text. Check spelling and capitals.`,
    };

  const map = new Map(result.map).set(placeholder, value);
  const items = new Map(result.items).set(placeholder, { type, source: "user" });
  return { ok: true, result: { maskedText, map, items }, count, text: value };
}

/** Put the original value back everywhere and forget the placeholder. */
export function removeMask(result: MaskResult, placeholder: string): MaskResult {
  const original = result.map.get(placeholder);
  if (original === undefined) return result;
  const maskedText = result.maskedText.split(placeholder).join(original);
  const map = new Map(result.map);
  const items = new Map(result.items);
  map.delete(placeholder);
  items.delete(placeholder);
  return { maskedText, map, items };
}

/** Give a masked value another type. It gets a new placeholder of that type. */
export function retypeMask(result: MaskResult, placeholder: string, type: string): MaskResult {
  const item = result.items.get(placeholder);
  const original = result.map.get(placeholder);
  if (!item || original === undefined || item.type === type) return result;
  const next = nextPlaceholder(result.items, type);
  const map = new Map(result.map);
  const items = new Map(result.items);
  map.delete(placeholder);
  items.delete(placeholder);
  map.set(next, original);
  items.set(next, { ...item, type });
  return { maskedText: result.maskedText.split(placeholder).join(next), map, items };
}
