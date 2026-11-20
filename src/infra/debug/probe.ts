import {
  ThinkingLevel,
  type GenerateContentRequest,
  type ModelParams,
  type SingleRequestOptions,
} from "firebase/ai";
import { DEFAULT_PERSPECTIVE, NO_ISSUE, NO_SEVERITY } from "@/core/enums";
import { getContractPack } from "@/core/packs";
import { CLOUD_FALLBACK_MODEL, CLOUD_MODEL, tools } from "@/infra/config";
import { buildAgentSystemInstruction, buildStrictAgentModelParams } from "@/infra/modelParams";
import { nextTraceId, pushTrace } from "./store";

export const PROBE_TIMEOUT_MS = 120_000;
export const PROBE_COMPARISON_MODEL = CLOUD_FALLBACK_MODEL;
const VALID_SAMPLE_CLAUSE_IDS = new Set(["C1", "C2", "C3", "C4", "C5"]);
const VALID_ISSUE_CODES = new Set(getContractPack().issueCodes);

export interface ProbeSpec {
  id: "P1" | "P2" | "P3" | "P4";
  label: string;
  model: string;
  expectJson?: boolean;
  inCloudParams: ModelParams;
  request: string | GenerateContentRequest;
}

export interface ProbeResult {
  id: ProbeSpec["id"];
  label: string;
  model: string;
  status: "running" | "ok" | "error";
  firstChunkMs?: number;
  latencyMs?: number;
  finishReason?: string;
  outputChars: number;
  outputTokens?: number;
  thoughtsTokens?: number;
  parseOk?: boolean;
  riskCount?: number;
  invalidIdCount?: number;
  tail?: string;
  error?: string;
}

/** Synthetic 5-clause SCR metadata only (zero contract/masked text). */
export const SAMPLE_SCR_PAYLOAD = JSON.stringify({
  perspective: DEFAULT_PERSPECTIVE,
  mode: "strict",
  clauses: [
    {
      clauseId: "C1",
      clauseType: "DEFINITION",
      issueCode: NO_ISSUE,
      severity: NO_SEVERITY,
      confidence: 0.9,
      injectionFlag: false,
    },
    {
      clauseId: "C2",
      clauseType: "TERM_SURVIVAL",
      issueCode: "PERPETUAL_SURVIVAL",
      severity: "MEDIUM",
      confidence: 0.85,
      injectionFlag: false,
    },
    {
      clauseId: "C3",
      clauseType: "AMENDMENT",
      issueCode: "UNILATERAL_AMENDMENT",
      severity: "HIGH",
      confidence: 0.92,
      injectionFlag: false,
    },
    {
      clauseId: "C4",
      clauseType: "TERM",
      issueCode: NO_ISSUE,
      severity: NO_SEVERITY,
      confidence: 0.88,
      injectionFlag: false,
    },
    {
      clauseId: "C5",
      clauseType: "GOVERNING_LAW",
      issueCode: NO_ISSUE,
      severity: NO_SEVERITY,
      confidence: 0.95,
      injectionFlag: false,
    },
  ],
});

export function buildProbeSpecs(): ProbeSpec[] {
  const strictFixed = buildStrictAgentModelParams(DEFAULT_PERSPECTIVE);
  const scrRequest: GenerateContentRequest = {
    contents: [{ role: "user", parts: [{ type: "text", text: SAMPLE_SCR_PAYLOAD }] }],
  };

  return [
    {
      id: "P1",
      label: "Baseline ('Reply OK', no config)",
      model: CLOUD_MODEL,
      inCloudParams: { model: CLOUD_MODEL },
      request: "Reply OK",
    },
    {
      id: "P2",
      label: "Uncapped Strict (old prompt + no maxItems/maxOutputTokens)",
      model: CLOUD_MODEL,
      expectJson: true,
      inCloudParams: {
        model: CLOUD_MODEL,
        systemInstruction: buildAgentSystemInstruction(DEFAULT_PERSPECTIVE, "agent"),
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: tools.submit_review.parameters,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
            includeThoughts: false,
          },
        },
      },
      request: scrRequest,
    },
    {
      id: "P3",
      label: "Fixed Strict (4096 tokens + maxItems 10 + agentStrict)",
      model: CLOUD_MODEL,
      expectJson: true,
      inCloudParams: strictFixed,
      request: scrRequest,
    },
    {
      id: "P4",
      label: `Fixed Strict (${PROBE_COMPARISON_MODEL})`,
      model: PROBE_COMPARISON_MODEL,
      expectJson: true,
      inCloudParams: {
        ...strictFixed,
        model: PROBE_COMPARISON_MODEL,
      },
      request: scrRequest,
    },
  ];
}

export interface ProbeUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

export interface StreamLike {
  stream: AsyncIterable<{ text(): string; usageMetadata?: ProbeUsageMetadata }>;
  response: Promise<{
    text(): string;
    candidates?: Array<{ finishReason?: string }>;
    usageMetadata?: ProbeUsageMetadata;
  }>;
}

function validateProbeJson(raw: string): {
  parseOk: boolean;
  riskCount?: number;
  invalidIdCount?: number;
} {
  try {
    const parsed = JSON.parse(raw) as { risks?: unknown };
    if (!parsed || !Array.isArray(parsed.risks)) return { parseOk: false };
    let riskCount = 0;
    let invalidIdCount = 0;
    for (const item of parsed.risks) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      riskCount++;
      const cid = typeof r.clauseId === "string" ? r.clauseId : "";
      const code = typeof r.issueCode === "string" ? r.issueCode : "";
      if (!VALID_SAMPLE_CLAUSE_IDS.has(cid) || (code && !VALID_ISSUE_CODES.has(code))) {
        invalidIdCount++;
      }
    }
    return { parseOk: true, riskCount, invalidIdCount };
  } catch {
    return { parseOk: false };
  }
}

export type ProbeStreamRunner = (
  spec: ProbeSpec,
  requestOptions: SingleRequestOptions,
) => Promise<StreamLike>;

const defaultStreamRunner: ProbeStreamRunner = async (spec, requestOptions) => {
  const { createCloudModel } = await import("@/infra/firebase");
  const model = createCloudModel(spec.inCloudParams);
  return model.generateContentStream(
    spec.request,
    requestOptions,
  ) as unknown as Promise<StreamLike>;
};

/** Run P1–P4 sequentially with a 120s streaming timeout to diagnose cloud latency vs runaway output. */
export async function runLatencyProbe(
  onUpdate?: (results: ProbeResult[]) => void,
  streamRunner: ProbeStreamRunner = defaultStreamRunner,
): Promise<ProbeResult[]> {
  const specs = buildProbeSpecs();
  const results: ProbeResult[] = [];

  for (const spec of specs) {
    const entry: ProbeResult = {
      id: spec.id,
      label: spec.label,
      model: spec.model,
      status: "running",
      outputChars: 0,
    };
    results.push(entry);
    onUpdate?.([...results]);

    const t0 = performance.now();
    const promptStr =
      typeof spec.request === "string" ? spec.request : JSON.stringify(spec.request);
    let outputText = "";
    let firstChunkMs: number | undefined;
    let lastChunkUsage: ProbeUsageMetadata | undefined;

    try {
      const { stream, response } = await streamRunner(spec, { timeout: PROBE_TIMEOUT_MS });
      for await (const chunk of stream) {
        const piece = chunk.text();
        if (firstChunkMs === undefined && piece.length > 0) {
          firstChunkMs = Math.round(performance.now() - t0);
        }
        if (chunk.usageMetadata) lastChunkUsage = chunk.usageMetadata;
        outputText += piece;
      }
      const finalResp = await response;
      const latencyMs = Math.round(performance.now() - t0);
      if (!outputText) outputText = finalResp.text();
      const finishReason = finalResp.candidates?.[0]?.finishReason;
      const um = finalResp.usageMetadata ?? lastChunkUsage;
      const check = spec.expectJson ? validateProbeJson(outputText) : undefined;

      entry.status = "ok";
      entry.firstChunkMs = firstChunkMs;
      entry.latencyMs = latencyMs;
      entry.finishReason = finishReason;
      entry.outputChars = outputText.length;
      entry.outputTokens = um?.candidatesTokenCount;
      entry.thoughtsTokens = um?.thoughtsTokenCount;
      entry.parseOk = check?.parseOk;
      entry.riskCount = check?.riskCount;
      entry.invalidIdCount = check?.invalidIdCount;
      entry.tail = outputText.slice(-80);

      pushTrace({
        id: nextTraceId(),
        label: "agent",
        where: "cloud",
        model: `${spec.model} [${spec.id}]`,
        finishReason,
        startedAt: Date.now(),
        latencyMs,
        firstChunkMs,
        promptChars: promptStr.length,
        prompt: promptStr,
        configured: spec.inCloudParams as unknown as Record<string, unknown>,
        usage: um
          ? {
              prompt: um.promptTokenCount,
              output: um.candidatesTokenCount,
              thoughts: um.thoughtsTokenCount,
              total: um.totalTokenCount,
              estimated: false,
            }
          : undefined,
        rawText: outputText,
        sensitive: false,
      });
    } catch (err) {
      const latencyMs = Math.round(performance.now() - t0);
      const message = err instanceof Error ? err.message : String(err);
      entry.status = "error";
      entry.firstChunkMs = firstChunkMs;
      entry.latencyMs = latencyMs;
      entry.outputChars = outputText.length;
      entry.tail = outputText ? outputText.slice(-80) : undefined;
      entry.error = message;

      pushTrace({
        id: nextTraceId(),
        label: "agent",
        where: "cloud",
        model: `${spec.model} [${spec.id}]`,
        startedAt: Date.now(),
        latencyMs,
        firstChunkMs,
        promptChars: promptStr.length,
        prompt: promptStr,
        configured: spec.inCloudParams as unknown as Record<string, unknown>,
        rawText: outputText || undefined,
        sensitive: false,
        error: message,
      });
    }

    onUpdate?.([...results]);
  }

  return results;
}
