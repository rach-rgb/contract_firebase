import { analyzeInCloud } from "./analyzeCloud";
import { analyzeOnDevice } from "./analyzeOnDevice";
import type { Analysis } from "@/core/types";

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
