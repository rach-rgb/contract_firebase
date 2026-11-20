import type { CallLabel } from "@/infra/modelCalls";
import { isLocalDebug } from "./local";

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
  finishReason?: string;
  startedAt: number;
  latencyMs: number;
  /** Time to first streamed chunk in ms (only set for streaming calls / probes). */
  firstChunkMs?: number;
  promptChars: number;
  /** User prompt sent to the model. Kept in memory only; see `sensitive`. */
  prompt: string;
  /** Params configured in the app (model, generation config / schema, system instruction). */
  configured?: Record<string, unknown>;
  /** Runtime params reported by the browser's on-device model (`LanguageModel.params()`). */
  deviceParams?: Record<string, unknown>;
  usage?: {
    prompt?: number;
    output?: number;
    /** Internal "thinking" tokens (billed, but not part of the visible output). */
    thoughts?: number;
    total?: number;
    estimated: boolean;
  };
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
  simulateDeviceReady: boolean;
}

export interface DebugSnapshot {
  traces: CallTrace[];
  downloads: DownloadTrace[];
  flags: DebugFlags;
}

const FLAGS_KEY = "debug-flags";
const defaultFlags = (): DebugFlags => ({
  mock: {
    mask: "off",
    classify: "off",
    ask_device: "off",
    agent: "off",
  },
  skipSetup: false,
  simulateDeviceReady: false,
});

function loadFlags(): DebugFlags {
  const base = defaultFlags();
  if (!isLocalDebug) return base;
  try {
    const saved = JSON.parse(sessionStorage.getItem(FLAGS_KEY) ?? "null") as Partial<DebugFlags>;
    if (saved) {
      return {
        mock: { ...base.mock, ...saved.mock },
        skipSetup: !!saved.skipSetup,
        simulateDeviceReady: !!saved.simulateDeviceReady,
      };
    }
  } catch {
    /* storage unavailable: use defaults */
  }
  return base;
}

let snapshot: DebugSnapshot = { traces: [], downloads: [], flags: loadFlags() };
const listeners = new Set<() => void>();
let nextId = 1;
export const nextTraceId = () => nextId++;

export function commit(next: Partial<DebugSnapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((l) => l());
}

export const subscribeDebug = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const getDebugSnapshot = () => snapshot;

export function setFlags(patch: {
  mock?: Partial<Record<CallLabel, MockMode>>;
  skipSetup?: boolean;
  simulateDeviceReady?: boolean;
}) {
  if (!isLocalDebug) return;
  const flags: DebugFlags = {
    mock: { ...snapshot.flags.mock, ...patch.mock },
    skipSetup: patch.skipSetup ?? snapshot.flags.skipSetup,
    simulateDeviceReady: patch.simulateDeviceReady ?? snapshot.flags.simulateDeviceReady,
  };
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

/** True when local debug simulates a ready on-device model (for testing Standard mode with mocks). */
export const shouldSimulateDeviceReady = () =>
  isLocalDebug && snapshot.flags.skipSetup && snapshot.flags.simulateDeviceReady;

export function pushTrace(t: CallTrace) {
  commit({ traces: [...snapshot.traces, t] });
}
