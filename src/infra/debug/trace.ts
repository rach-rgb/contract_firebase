import type { GenerateContentRequest, SingleRequestOptions } from "firebase/ai";
import { budgets } from "@/infra/config";
import type { CallLabel, GenerateResult, Generator, Initializable } from "@/infra/modelCalls";
import { isLocalDebug } from "./local";
import { takeCloudTap, resetCloudTap } from "./cloudTap";
import { mockResponse } from "./mock";
import {
  commit,
  getDebugSnapshot,
  nextTraceId,
  pushTrace,
  type CallTrace,
  type DownloadTrace,
} from "./store";

// ---- traced generate -------------------------------------------------------------------------

let deviceParamsP: Promise<Record<string, unknown> | undefined> | undefined;
/** Browser-reported on-device model params (topK / temperature limits). Cached. */
function getDeviceParams() {
  deviceParamsP ??= (async () => {
    try {
      const lm = (globalThis as unknown as { LanguageModel?: { params?: () => Promise<unknown> } })
        .LanguageModel;
      return ((await lm?.params?.()) as Record<string, unknown> | null) ?? undefined;
    } catch {
      return undefined;
    }
  })();
  return deviceParamsP;
}

const estimateTokens = (chars: number) => Math.ceil(chars / budgets.onDevice.charsPerToken);

interface UsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

/** Reported token usage, or a character-based estimate when the model reports none (on-device). */
function usageOf(metadata: unknown, prompt: string, output: string): CallTrace["usage"] {
  const um = metadata as UsageMetadata | undefined;
  if (um) {
    return {
      prompt: um.promptTokenCount,
      output: um.candidatesTokenCount,
      thoughts: um.thoughtsTokenCount,
      total: um.totalTokenCount,
      estimated: false,
    };
  }
  return {
    prompt: estimateTokens(prompt.length),
    output: estimateTokens(output.length),
    estimated: true,
  };
}

/** Drop-in replacement for `model.generateContent(prompt)` with tracing and mock support. */
export async function tracedGenerate<R extends GenerateResult>(
  label: CallLabel,
  model: Generator<R>,
  request: string | GenerateContentRequest,
  configured?: Record<string, unknown>,
  requestOptions?: SingleRequestOptions,
): Promise<R> {
  if (!isLocalDebug) return model.generateContent(request, requestOptions);

  const prompt = typeof request === "string" ? request : JSON.stringify(request);
  const where = label === "agent" ? "cloud" : "on-device";
  const base = {
    id: nextTraceId(),
    label,
    where,
    model: typeof configured?.model === "string" ? configured.model : "on-device model",
    startedAt: Date.now(),
    promptChars: prompt.length,
    prompt,
    configured,
    // Masking and ask_device read original contract text; keep traces hidden.
    sensitive: label === "mask" || label === "ask_device",
  } as const;

  const mode = getDebugSnapshot().flags.mock[label];
  if (mode !== "off") {
    if (mode === "fail") {
      const error = `[debug] simulated ${label} failure`;
      pushTrace({ ...base, latencyMs: 0, skipped: "fail", error });
      throw new Error(error);
    }
    const mock = mockResponse(label);
    let mockFinishReason: string | undefined;
    try {
      mockFinishReason = (
        JSON.parse(mock.rawResponse) as { candidates?: Array<{ finishReason?: string }> }
      ).candidates?.[0]?.finishReason;
    } catch {
      /* ignore */
    }
    pushTrace({
      ...base,
      latencyMs: 0,
      skipped: "mock",
      modelVersion: mock.modelVersion,
      inferenceSource: mock.inferenceSource,
      finishReason: mockFinishReason,
      usage: usageOf(mock.usageMetadata, prompt, mock.text),
      rawText: mock.text,
      rawResponse: mock.rawResponse,
    });
    const { functionCall } = mock;
    return {
      response: {
        text: () => mock.text,
        functionCalls: () => (functionCall ? [functionCall] : undefined),
        candidates: [
          {
            content: {
              role: "model",
              parts: [functionCall ? { functionCall } : { text: mock.text }],
            },
            finishReason: mockFinishReason ?? "STOP",
          },
        ],
        usageMetadata: mock.usageMetadata,
        inferenceSource: mock.inferenceSource,
      },
    } as unknown as R;
  }

  resetCloudTap();
  const deviceParams = where === "on-device" ? await getDeviceParams() : undefined;
  const t0 = performance.now();
  try {
    const result = await model.generateContent(request, requestOptions);
    const latencyMs = Math.round(performance.now() - t0);
    const r = result.response;
    const rawText = r.text();
    let rawResponse: string | undefined;
    try {
      rawResponse = JSON.stringify(r, null, 2); // functions are dropped by JSON
    } catch {
      /* ignore */
    }
    const usage = usageOf(r.usageMetadata, prompt, rawText);
    const finishReason = r.candidates?.[0]?.finishReason;
    const tap = where === "cloud" ? takeCloudTap() : null;
    pushTrace({
      ...base,
      latencyMs,
      deviceParams,
      modelVersion: tap?.modelVersion,
      inferenceSource: r.inferenceSource,
      finishReason,
      usage,
      rawText,
      rawResponse: tap?.raw ?? rawResponse,
    });
    return result;
  } catch (e) {
    pushTrace({
      ...base,
      latencyMs: Math.round(performance.now() - t0),
      deviceParams,
      // Error body (e.g. HTTP 500 JSON) captured by the fetch tap, when there is one.
      rawResponse: where === "cloud" ? (takeCloudTap()?.raw ?? undefined) : undefined,
      error: e instanceof Error ? e.message : String(e),
    });
    throw e;
  }
}

// ---- on-device model download ----------------------------------------------------------------

/** `initializeDeviceModel` with a progress/timing log. The caller's progress callback still runs. */
export async function tracedInit(
  name: string,
  model: Initializable,
  onProgress?: (p: number) => void,
): Promise<void> {
  if (!isLocalDebug) return model.initializeDeviceModel(onProgress);

  const trace: DownloadTrace = { name, startedAt: performance.now(), samples: [] };
  // `trace` is mutated in place; a new array identity is enough to notify subscribers.
  const publish = () => commit({ downloads: [...getDebugSnapshot().downloads] });
  const lm = (globalThis as unknown as { LanguageModel?: { availability?: () => Promise<string> } })
    .LanguageModel;
  try {
    trace.availabilityBefore = await lm?.availability?.();
  } catch {
    trace.availabilityBefore = "unknown";
  }
  commit({ downloads: [...getDebugSnapshot().downloads, trace] });

  let lastP = -1;
  try {
    await model.initializeDeviceModel((p) => {
      if (p - lastP >= 0.01 || p === 1) {
        lastP = p;
        trace.samples.push({ t: Math.round(performance.now() - trace.startedAt), p });
        publish();
      }
      onProgress?.(p);
    });
  } catch (e) {
    trace.error = e instanceof Error ? e.message : String(e);
    throw e;
  } finally {
    trace.endedAt = performance.now();
    publish();
  }
}
