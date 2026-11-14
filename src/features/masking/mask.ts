import { CHUNK_MAX_CHARS, prompts, rules } from "@/infra/config";
import { chunkText } from "@/core/chunk";
import { generate } from "@/infra/modelCalls";
import { maskModel } from "@/infra/firebase";
import { maskParams } from "@/infra/modelParams";
import { PLACEHOLDER_ONLY_RE, PLACEHOLDER_RE } from "@/core/placeholders";
import type { Entity, MaskItem, MaskResult, MaskSource } from "@/core/types";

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
  const result = await generate(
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
  skipModel = false,
): Promise<MaskResult> {
  const masker = new Masker();
  const regexMasked = regexMask(raw, masker);
  if (skipModel) {
    onProgress?.(1, 1);
    return { maskedText: regexMasked, map: masker.map, items: masker.items };
  }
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
