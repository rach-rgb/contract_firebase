import { CHUNK_MAX_CHARS, prompts } from "@/infra/config";
import { chunkText } from "@/core/chunk";
import { generate } from "@/infra/modelCalls";
import { fallbackModel } from "@/infra/firebase";
import { fallbackParams } from "@/infra/modelParams";
import { parseAnalysis, sortRisks } from "./analysisParse";
import type { Analysis, Risk } from "@/core/types";

/** Reduced analysis: chunk the masked text and summarize each part on-device. */
export async function analyzeOnDevice(
  maskedText: string,
  onProgress?: (done: number, total: number) => void,
): Promise<Analysis> {
  const chunks = chunkText(maskedText, CHUNK_MAX_CHARS);
  const summaries: string[] = [];
  const risks: Risk[] = [];
  onProgress?.(0, chunks.length);
  for (let i = 0; i < chunks.length; i++) {
    const res = await generate(
      "fallback",
      fallbackModel,
      `${prompts.fallback}\n\nExcerpt:\n${chunks[i]}`,
      fallbackParams,
    );
    const parsed = parseAnalysis(res.response.text());
    summaries.push(parsed.summary);
    for (const r of parsed.risks) risks.push({ ...r, clauseRef: `Part ${i + 1}` });
    onProgress?.(i + 1, chunks.length);
  }
  return { source: "on-device", summary: summaries.join(" "), risks: sortRisks(risks) };
}
