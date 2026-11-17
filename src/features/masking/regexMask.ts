import { rules } from "@/infra/config";
import { PLACEHOLDER_RE } from "@/core/placeholders";
import type { Entity, MaskItem, MaskResult, MaskSource } from "@/core/types";

export class Masker {
  map = new Map<string, string>(); // placeholder -> original
  items = new Map<string, MaskItem>(); // placeholder -> type + source
  private reverse = new Map<string, string>(); // original -> placeholder
  private counters = new Map<string, number>();

  placeholderFor(type: string, original: string, source: MaskSource = "model"): string {
    const existing = this.reverse.get(original);
    if (existing) return existing;
    const n = (this.counters.get(type) ?? 0) + 1;
    this.counters.set(type, n);
    const ph = rules.placeholderFormat.replace("{TYPE}", type).replace("{N}", String(n));
    this.map.set(ph, original);
    this.items.set(ph, { type, source });
    this.reverse.set(original, ph);
    return ph;
  }
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Replace the given texts in one pass, leaving existing placeholders untouched. */
export function replaceEntities(text: string, entities: Entity[], masker: Masker): string {
  if (!entities.length) return text;
  const typeOf = new Map(entities.map((e) => [e.text, e.type]));
  const alts = [...typeOf.keys()].sort((a, b) => b.length - a.length).map(escapeRe);
  const re = new RegExp(`${PLACEHOLDER_RE.source}|(${alts.join("|")})`, "g");
  return text.replace(re, (m, hit) => (hit ? masker.placeholderFor(typeOf.get(hit)!, hit) : m));
}

/** Step 1: regex masking from shared/masking-rules.json. */
export function regexMask(text: string, masker: Masker): string {
  let out = text;
  for (const rule of rules.regexRules) {
    const re = new RegExp(rule.pattern, rule.flags);
    out = out.replace(re, (m) => masker.placeholderFor(rule.type, m, "pattern"));
  }
  return out;
}

/** Run the deterministic regex pass alone (without the on-device model). */
export function maskByRegex(raw: string): MaskResult {
  const masker = new Masker();
  return { maskedText: regexMask(raw, masker), map: masker.map, items: masker.items };
}
