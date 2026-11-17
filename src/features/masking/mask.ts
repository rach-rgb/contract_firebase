import { CHUNK_MAX_CHARS, prompts } from "@/infra/config";
import { chunkText } from "@/core/chunk";
import { generate } from "@/infra/modelCalls";
import { maskModel } from "@/infra/firebase";
import { maskParams } from "@/infra/modelParams";
import { PLACEHOLDER_ONLY_RE } from "@/core/placeholders";
import type { Entity, MaskResult } from "@/core/types";
import { Masker, regexMask, replaceEntities } from "./regexMask";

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
