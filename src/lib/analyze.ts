import { CHUNK_MAX_CHARS, prompts } from "./config";
import { chunkText } from "./chunk";
import { tracedGenerate } from "./debug";
import { cloudModel, fallbackModel } from "./firebase";
import { cloudParams, fallbackParams } from "./modelParams";

export type Severity = "HIGH" | "MEDIUM" | "LOW";

export interface Risk {
  clauseRef?: string;
  severity: Severity;
  issue: string;
  suggestion?: string;
}

export interface Analysis {
  source: "cloud" | "on-device";
  summary: string;
  risks: Risk[];
}

async function analyzeInCloud(maskedText: string): Promise<Analysis> {
  const result = await tracedGenerate("cloud", cloudModel, maskedText, cloudParams);
  const parsed = JSON.parse(result.response.text()) as { summary: string; risks: Risk[] };
  return { source: "cloud", summary: parsed.summary, risks: parsed.risks ?? [] };
}

async function analyzeOnDevice(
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
    const parsed = JSON.parse(res.response.text()) as { summary: string; risks: Risk[] };
    summaries.push(parsed.summary);
    for (const r of parsed.risks ?? []) risks.push({ ...r, clauseRef: `Part ${i + 1}` });
    onProgress?.(i + 1, chunks.length);
  }
  const order = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  risks.sort((a, b) => order[a.severity] - order[b.severity]);
  return { source: "on-device", summary: summaries.join(" "), risks };
}

/** Cloud first; on any cloud failure, fall back to on-device (app-level, not SDK-level). */
export async function analyze(
  maskedText: string,
  onFallback?: (cloudError: unknown) => void,
  onProgress?: (done: number, total: number) => void,
): Promise<Analysis> {
  try {
    return await analyzeInCloud(maskedText);
  } catch (err) {
    console.warn("Cloud analysis failed, falling back to on-device", err);
    onFallback?.(err);
    return analyzeOnDevice(maskedText, onProgress);
  }
}
