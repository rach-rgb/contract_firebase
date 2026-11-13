/**
 * Developer diagnostics: model-call traces, on-device model download log, and mock/skip switches.
 *
 * Everything here is active ONLY when the page is served from localhost (`isLocalDebug`).
 * That is a convenience gate, not a security boundary. Mock modes additionally require an
 * explicit opt-in (default off), so a localhost run never silently fakes results.
 *
 * Privacy: traces live in browser memory only. Prompts are never stored (only their length).
 * Responses of on-device masking calls contain original contract text, so they are flagged
 * `sensitive` and never logged to the console or sent anywhere.
 */
import { budgets } from "./config";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Single source of truth: exact hostname match (no includes/endsWith, no LAN addresses). */
export const isLocalDebug: boolean =
  typeof location !== "undefined" && LOCAL_HOSTS.has(location.hostname);

export type CallLabel = "mask" | "cloud" | "fallback";
export type MockMode = "off" | "mock" | "fail";

export interface CallTrace {
  id: number;
  label: CallLabel;
  where: "on-device" | "cloud";
  /** Configured model name (cloud) or "on-device model". */
  model: string;
  /** Actual model version reported by the cloud response, when available. */
  modelVersion?: string;
  inferenceSource?: string;
  startedAt: number;
  latencyMs: number;
  promptChars: number;
  /** User prompt sent to the model. Kept in memory only; see `sensitive`. */
  prompt: string;
  /** Params configured in the app (model, generation config / schema, system instruction). */
  configured?: Record<string, unknown>;
  /** Runtime params reported by the browser's on-device model (`LanguageModel.params()`). */
  deviceParams?: Record<string, unknown>;
  usage?: { prompt?: number; output?: number; total?: number; estimated: boolean };
  /** Model output text. */
  rawText?: string;
  /** Full response (HTTP body for cloud, serialized SDK response on-device) or error body. */
  rawResponse?: string;
  /** Prompt/output may contain original contract text: hide behind a reveal in the UI. */
  sensitive: boolean;
  skipped?: "mock" | "fail";
  error?: string;
}

export interface DownloadTrace {
  name: string;
  availabilityBefore?: string;
  startedAt: number;
  endedAt?: number;
  /** Progress samples: ms since start and 0..1 value. */
  samples: { t: number; p: number }[];
  error?: string;
}

export interface DebugFlags {
  mock: Record<CallLabel, MockMode>;
  skipSetup: boolean;
}

export interface DebugSnapshot {
  traces: CallTrace[];
  downloads: DownloadTrace[];
  flags: DebugFlags;
}

const FLAGS_KEY = "debug-flags";
const defaultFlags = (): DebugFlags => ({
  mock: { mask: "off", cloud: "off", fallback: "off" },
  skipSetup: false,
});

function loadFlags(): DebugFlags {
  const base = defaultFlags();
  if (!isLocalDebug) return base;
  try {
    const saved = JSON.parse(sessionStorage.getItem(FLAGS_KEY) ?? "null") as Partial<DebugFlags>;
    if (saved) return { mock: { ...base.mock, ...saved.mock }, skipSetup: !!saved.skipSetup };
  } catch {
    /* storage unavailable: use defaults */
  }
  return base;
}

let snapshot: DebugSnapshot = { traces: [], downloads: [], flags: loadFlags() };
const listeners = new Set<() => void>();
let nextId = 1;

function commit(next: Partial<DebugSnapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((l) => l());
}

export const subscribeDebug = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const getDebugSnapshot = () => snapshot;

export function setFlags(patch: Partial<DebugFlags>) {
  if (!isLocalDebug) return;
  const flags = { ...snapshot.flags, ...patch };
  try {
    sessionStorage.setItem(FLAGS_KEY, JSON.stringify(flags));
  } catch {
    /* ignore */
  }
  commit({ flags });
}

export function clearTraces() {
  commit({ traces: [], downloads: [] });
}

/** True when the dev asked to skip on-device checks and the model download. */
export const shouldSkipSetup = () => isLocalDebug && snapshot.flags.skipSetup;

// ---- cloud raw response tap (the SDK does not expose `modelVersion`) -------------------------

interface CloudTap {
  modelVersion?: string;
  raw?: string;
}
let lastCloudTap = null as CloudTap | null;
const takeCloudTap = (): CloudTap | null => lastCloudTap;

if (isLocalDebug && typeof window !== "undefined" && typeof window.fetch === "function") {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await realFetch(input, init);
    try {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes(":generateContent")) {
        // Clone so the SDK still reads the original body. Cloud requests carry masked text only.
        const body = await res.clone().text();
        let modelVersion: string | undefined;
        try {
          modelVersion = (JSON.parse(body) as { modelVersion?: string }).modelVersion;
        } catch {
          /* non-JSON body */
        }
        lastCloudTap = { modelVersion, raw: body };
      }
    } catch {
      /* tapping must never break the real call */
    }
    return res;
  };
}

// ---- mock fixtures ---------------------------------------------------------------------------

const MOCK_TEXT: Record<CallLabel, string> = {
  mask: JSON.stringify({ entities: [] }),
  cloud: JSON.stringify({
    summary: "[MOCK] Debug fixture. The model was not called.",
    risks: [
      {
        clauseRef: "Mock clause",
        severity: "MEDIUM",
        issue: "[MOCK] Example risk from a debug fixture.",
        suggestion: "Disable the mock switch to run the real model.",
      },
    ],
  }),
  fallback: JSON.stringify({ summary: "[MOCK] Debug fixture.", risks: [] }),
};

// ---- traced generate -------------------------------------------------------------------------

interface GenerateResult {
  response: { text(): string; usageMetadata?: unknown; inferenceSource?: string };
}
interface Generator<R extends GenerateResult> {
  generateContent(prompt: string): Promise<R>;
}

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

function pushTrace(t: CallTrace) {
  commit({ traces: [...snapshot.traces, t] });
}

/** Drop-in replacement for `model.generateContent(prompt)` with tracing and mock support. */
export async function tracedGenerate<R extends GenerateResult>(
  label: CallLabel,
  model: Generator<R>,
  prompt: string,
  configured?: Record<string, unknown>,
): Promise<R> {
  if (!isLocalDebug) return model.generateContent(prompt);

  const where = label === "cloud" ? "cloud" : "on-device";
  const base = {
    id: nextId++,
    label,
    where,
    model: typeof configured?.model === "string" ? configured.model : "on-device model",
    startedAt: Date.now(),
    promptChars: prompt.length,
    prompt,
    configured,
    // Only the mask step sends original contract text; fallback/cloud get masked text.
    sensitive: label === "mask",
  } as const;

  const mode = snapshot.flags.mock[label];
  if (mode !== "off") {
    if (mode === "fail") {
      const error = `[debug] simulated ${label} failure`;
      pushTrace({ ...base, latencyMs: 0, skipped: "fail", error });
      throw new Error(error);
    }
    const text = MOCK_TEXT[label];
    pushTrace({ ...base, latencyMs: 0, skipped: "mock", rawText: text });
    return { response: { text: () => text } } as unknown as R;
  }

  lastCloudTap = null;
  const deviceParams = where === "on-device" ? await getDeviceParams() : undefined;
  const t0 = performance.now();
  try {
    const result = await model.generateContent(prompt);
    const latencyMs = Math.round(performance.now() - t0);
    const r = result.response;
    const rawText = r.text();
    let rawResponse: string | undefined;
    try {
      rawResponse = JSON.stringify(r, null, 2); // functions are dropped by JSON
    } catch {
      /* ignore */
    }
    const um = r.usageMetadata as
      | { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number }
      | undefined;
    const usage: CallTrace["usage"] = um
      ? {
          prompt: um.promptTokenCount,
          output: um.candidatesTokenCount,
          total: um.totalTokenCount,
          estimated: false,
        }
      : {
          prompt: estimateTokens(prompt.length),
          output: estimateTokens(rawText.length),
          estimated: true,
        };
    const tap = where === "cloud" ? takeCloudTap() : null;
    pushTrace({
      ...base,
      latencyMs,
      deviceParams,
      modelVersion: tap?.modelVersion,
      inferenceSource: r.inferenceSource,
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

interface Initializable {
  initializeDeviceModel(onDownloadProgress?: (p: number) => void): Promise<void>;
}

/** `initializeDeviceModel` with a progress/timing log. The caller's progress callback still runs. */
export async function tracedInit(
  name: string,
  model: Initializable,
  onProgress?: (p: number) => void,
): Promise<void> {
  if (!isLocalDebug) return model.initializeDeviceModel(onProgress);

  const trace: DownloadTrace = { name, startedAt: performance.now(), samples: [] };
  // `trace` is mutated in place; a new array identity is enough to notify subscribers.
  const publish = () => commit({ downloads: [...snapshot.downloads] });
  const lm = (globalThis as unknown as { LanguageModel?: { availability?: () => Promise<string> } })
    .LanguageModel;
  try {
    trace.availabilityBefore = await lm?.availability?.();
  } catch {
    trace.availabilityBefore = "unknown";
  }
  commit({ downloads: [...snapshot.downloads, trace] });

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
