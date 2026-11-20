import { rules } from "@/infra/config";
import { PLACEHOLDER_RE } from "@/core/placeholders";
import type { Entity, MaskItem, MaskResult, MaskSource } from "@/core/types";

/** Types whose short names (a defined alias, the name without "Inc.") are hidden too. */
const ALIAS_TYPES = new Set(["PARTY", "PERSON", "PROJECT"]);
/** `[PARTY_1] ("Kestrel")`, `[PARTY_1] (the "Kestrel")`, `(hereinafter referred to as "Kestrel")`. */
const DEFINED_ALIAS_RE =
  /(\[[A-Z_]+_\d+\])\s*\(\s*(?:the\s+|hereinafter\s+(?:referred\s+to\s+as\s+)?(?:the\s+)?)?["“]([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,3})["”]/g;
/** A company name's legal suffix: "Kestrel Dynamics, Inc." is also written "Kestrel Dynamics". */
const LEGAL_SUFFIX_RE =
  /,?\s+(?:Co\.,?\s*Ltd\.?|Inc\.?|Incorporated|LLC|L\.L\.C\.?|Ltd\.?|Limited|Corp\.?|Corporation|GmbH|L\.P\.|LP|LLP|plc|PLC|AG|S\.A\.|N\.V\.|B\.V\.)$/;
const MIN_ALIAS_LENGTH = 3;
const ALIAS_STOP_WORDS = new Set(rules.aliasStopWords.map((w) => w.toLowerCase()));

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

/**
 * Hide every match of one rule. A rule may name the part to hide with `(?<value>...)`, so a
 * label such as "Attn:" or "represented by" stays readable and only the name is hidden.
 */
function applyRule(text: string, rule: (typeof rules.regexRules)[number], masker: Masker): string {
  const flags = rule.flags.includes("d") ? rule.flags : `${rule.flags}d`;
  const re = new RegExp(rule.pattern, flags);
  let out = "";
  let last = 0;
  for (const m of text.matchAll(re)) {
    const span = m.indices?.groups?.value ?? m.indices?.[0];
    if (!span || span[0] === span[1]) continue;
    const [start, end] = span;
    out += text.slice(last, start);
    out += masker.placeholderFor(rule.type, text.slice(start, end), "pattern");
    last = end;
  }
  return out + text.slice(last);
}

/** Step 1: regex masking from shared/masking-rules.json, in file order. */
export function regexMask(text: string, masker: Masker): string {
  let out = text;
  for (const rule of rules.regexRules) out = applyRule(out, rule, masker);
  return out;
}

/**
 * An alias is a usable name unless it, or any word in it, is a role ("Licensor"), a generic word
 * ("Services") or a place ("Delaware", from "a Delaware Corporation"). Hiding those would hide
 * terms the review needs, such as the governing law.
 */
function usableAlias(alias: string): boolean {
  const lower = alias.toLowerCase();
  return (
    alias.length >= MIN_ALIAS_LENGTH &&
    !ALIAS_STOP_WORDS.has(lower) &&
    !lower.split(/\s+/).some((word) => ALIAS_STOP_WORDS.has(word))
  );
}

/**
 * Step 3: hide the short names of masked names, wherever they appear as whole words. A contract
 * names a party once in full and then uses its defined alias ("Kestrel") or its name without the
 * legal suffix ("Kestrel Dynamics"); a model or rule that found the full name misses those.
 */
export function maskAliases(text: string, masker: Masker): string {
  const aliases = new Map<string, string>(); // alias -> type
  for (const m of text.matchAll(DEFINED_ALIAS_RE)) {
    const type = masker.items.get(m[1])?.type;
    if (type && ALIAS_TYPES.has(type) && usableAlias(m[2])) aliases.set(m[2], type);
  }
  for (const [placeholder, original] of masker.map) {
    if (masker.items.get(placeholder)?.type !== "PARTY") continue;
    const base = original.replace(LEGAL_SUFFIX_RE, "").trim();
    if (base !== original && usableAlias(base)) aliases.set(base, "PARTY");
  }
  for (const known of masker.map.values()) aliases.delete(known);
  if (aliases.size === 0) return text;

  const alts = [...aliases.keys()].sort((a, b) => b.length - a.length).map(escapeRe);
  const re = new RegExp(
    `${PLACEHOLDER_RE.source}|(?<![\\p{L}\\p{N}])(${alts.join("|")})(?![\\p{L}\\p{N}])`,
    "gu",
  );
  return text.replace(re, (m, hit) =>
    hit ? masker.placeholderFor(aliases.get(hit)!, hit, "pattern") : m,
  );
}

/** Run the deterministic passes alone (rules and aliases, without the on-device model). */
export function maskByRegex(raw: string): MaskResult {
  const masker = new Masker();
  const maskedText = maskAliases(regexMask(raw, masker), masker);
  return { maskedText, map: masker.map, items: masker.items };
}
