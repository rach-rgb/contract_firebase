import { generate } from "@/infra/modelCalls";
import { cloudModel } from "@/infra/firebase";
import { cloudParams } from "@/infra/modelParams";
import { parseAnalysis, sortRisks } from "./analysisParse";
import type { Analysis } from "@/core/types";

/** Primary analysis: one cloud call over the masked text. */
export async function analyzeInCloud(maskedText: string): Promise<Analysis> {
  const result = await generate("cloud", cloudModel, maskedText, cloudParams);
  const { summary, risks } = parseAnalysis(result.response.text());
  return { source: "cloud", summary, risks: sortRisks(risks) };
}
