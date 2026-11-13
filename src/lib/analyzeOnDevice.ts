import { CHUNK_MAX_CHARS, prompts } from "./config";
import { chunkText } from "./chunk";
import { tracedGenerate } from "./debug";
import { fallbackModel } from "./firebase";
import { fallbackParams } from "./modelParams";
import { parseAnalysis, sortRisks } from "./analysisParse";
import type { Analysis, Risk } from "./types";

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
    const res = await tracedGenerate(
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
