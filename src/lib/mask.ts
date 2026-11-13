import { CHUNK_MAX_CHARS, prompts, rules } from "./config";
import { chunkText } from "./chunk";
import { tracedGenerate } from "./debug";
import { maskModel } from "./firebase";
import { maskParams } from "./modelParams";

export interface Entity {
  type: string;
  text: string;
}

/** How a value was detected: shared regex rules or the on-device model. */
export type MaskSource = "pattern" | "model";

export interface MaskItem {
  type: string;
  source: MaskSource;
}

export interface MaskResult {
  maskedText: string;
  /** placeholder -> original. Browser memory only; never sent anywhere. */
  map: Map<string, string>;
  /** placeholder -> type and detection source, for the review screen. */
  items: Map<string, MaskItem>;
}

const PLACEHOLDER_RE = /\[[A-Z_]+_\d+\]/g;
const PLACEHOLDER_ONLY_RE = /^\[?[A-Z_]+_\d+\]?$/;

class Masker {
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
function replaceEntities(text: string, entities: Entity[], masker: Masker): string {
  if (!entities.length) return text;
  const typeOf = new Map(entities.map((e) => [e.text, e.type]));
  const alts = [...typeOf.keys()].sort((a, b) => b.length - a.length).map(escapeRe);
  const re = new RegExp(`${PLACEHOLDER_RE.source}|(${alts.join("|")})`, "g");
  return text.replace(re, (m, hit) => (hit ? masker.placeholderFor(typeOf.get(hit)!, hit) : m));
}

/** Step 1: regex masking from shared/masking-rules.json. */
function regexMask(text: string, masker: Masker): string {
  let out = text;
  for (const rule of rules.regexRules) {
    const re = new RegExp(rule.pattern, rule.flags);
    out = out.replace(re, (m) => masker.placeholderFor(rule.type, m, "pattern"));
  }
  return out;
}

async function extractEntities(chunk: string): Promise<Entity[]> {
  const result = await tracedGenerate(
    "mask",
    maskModel,
    `${prompts.mask}\n\nExcerpt:\n${chunk}`,
    maskParams,
  );
  const parsed = JSON.parse(result.response.text()) as { entities?: Entity[] };
  return (parsed.entities ?? []).filter(
    (e) =>
      e &&
      typeof e.text === "string" &&
      e.text.trim().length >= 2 &&
      !PLACEHOLDER_ONLY_RE.test(e.text.trim()) &&
      chunk.includes(e.text), // drop hallucinated entities
  );
}

export async function maskText(
  raw: string,
  onProgress?: (done: number, total: number) => void,
): Promise<MaskResult> {
  const masker = new Masker();
  const regexMasked = regexMask(raw, masker);
  const chunks = chunkText(regexMasked, CHUNK_MAX_CHARS);

  const entities: Entity[] = [];
  onProgress?.(0, chunks.length);
  for (let i = 0; i < chunks.length; i++) {
    // Any failure aborts: we must never pass unmasked chunks along.
    entities.push(...(await extractEntities(chunks[i])));
    onProgress?.(i + 1, chunks.length);
  }

  const unique = [...new Map(entities.map((e) => [e.text, e])).values()];
  const maskedText = replaceEntities(regexMasked, unique, masker);
  return { maskedText, map: masker.map, items: masker.items };
}

/** Restore original values for display, in the browser only. */
export function restore(text: string, map: Map<string, string>): string {
  return text.replace(PLACEHOLDER_RE, (ph) => map.get(ph) ?? ph);
}
