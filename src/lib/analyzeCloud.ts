import { tracedGenerate } from "./debug";
import { cloudModel } from "./firebase";
import { cloudParams } from "./modelParams";
import { parseAnalysis, sortRisks } from "./analysisParse";
import type { Analysis } from "./types";

/** Primary analysis: one cloud call over the masked text. */
export async function analyzeInCloud(maskedText: string): Promise<Analysis> {
  const result = await tracedGenerate("cloud", cloudModel, maskedText, cloudParams);
  const { summary, risks } = parseAnalysis(result.response.text());
  return { source: "cloud", summary, risks: sortRisks(risks) };
}
