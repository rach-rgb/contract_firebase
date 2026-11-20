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
import { isLocalDebug } from "./local";
import { setModelCallHooks } from "@/infra/modelCalls";
import { tracedGenerate, tracedInit } from "./trace";

export { isLocalDebug } from "./local";
export {
  clearTraces,
  getDebugSnapshot,
  setFlags,
  shouldSimulateDeviceReady,
  shouldSkipSetup,
  subscribeDebug,
  type CallTrace,
  type DebugFlags,
  type DebugSnapshot,
  type DownloadTrace,
  type MockMode,
} from "./store";
export { tracedGenerate, tracedInit } from "./trace";
export { runLatencyProbe, type ProbeResult } from "./probe";

/** Route model calls through tracing/mocking. A no-op off localhost. Idempotent. */
export function installDebug() {
  if (isLocalDebug) setModelCallHooks({ generate: tracedGenerate, init: tracedInit });
}
