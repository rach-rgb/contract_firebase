import { CHUNK_MAX_CHARS, prompts } from "@/infra/config";
import { chunkText } from "@/core/chunk";
import { generate } from "@/infra/modelCalls";
import { maskModel } from "@/infra/firebase";
import { maskParams } from "@/infra/modelParams";
import { PLACEHOLDER_ONLY_RE, PLACEHOLDER_RE } from "@/core/placeholders";
import type { Entity, MaskResult } from "@/core/types";
import { Masker, maskAliases, regexMask, replaceEntities } from "./regexMask";

/** Tries per chunk: the on-device model now and then returns broken JSON, and a retry fixes it. */
const CHUNK_ATTEMPTS = 2;
const CONTAINS_PLACEHOLDER_RE = new RegExp(PLACEHOLDER_RE.source);

export interface MaskOptions {
  /** Called with chunks done / total. */
  onProgress?: (done: number, total: number) => void;
  /** Regex pass only, without the on-device model. Only Strict mode may send this result. */
  skipModel?: boolean;
  /** True once the user left this run: no further chunk is sent to the on-device model. */
  isCancelled?: () => boolean;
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
      !CONTAINS_PLACEHOLDER_RE.test(e.text) &&
      chunk.includes(e.text), // drop hallucinated entities
  );
}

async function extractWithRetry(chunk: string, isCancelled: () => boolean): Promise<Entity[]> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await extractEntities(chunk);
    } catch (e) {
      if (attempt >= CHUNK_ATTEMPTS || isCancelled()) throw e;
    }
  }
}

export async function maskText(raw: string, opts: MaskOptions = {}): Promise<MaskResult> {
  const { onProgress, skipModel = false, isCancelled = () => false } = opts;
  const masker = new Masker();
  const regexMasked = regexMask(raw, masker);
  if (skipModel) {
    onProgress?.(1, 1);
    const maskedText = maskAliases(regexMasked, masker);
    return { maskedText, map: masker.map, items: masker.items };
  }
  const chunks = chunkText(regexMasked, CHUNK_MAX_CHARS);

  const entities: Entity[] = [];
  onProgress?.(0, chunks.length);
  for (let i = 0; i < chunks.length; i++) {
    // A cancelled run must not keep the on-device model busy for the next file.
    if (isCancelled()) throw new Error("Hiding was cancelled.");
    // Any failure that survives the retry aborts: we must never pass unmasked chunks along.
    entities.push(...(await extractWithRetry(chunks[i], isCancelled)));
    onProgress?.(i + 1, chunks.length);
  }

  const unique = [...new Map(entities.map((e) => [e.text, e])).values()];
  // Short names of what the rules and the model found: "Kestrel" for "Kestrel Dynamics, Inc.".
  const maskedText = maskAliases(replaceEntities(regexMasked, unique, masker), masker);
  return { maskedText, map: masker.map, items: masker.items };
}
