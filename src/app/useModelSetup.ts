import { useEffect, useRef, useState } from "react";
import { shouldSimulateDeviceReady, shouldSkipSetup } from "@/infra/debug";
import { prepareOnDeviceModels } from "@/features/setup/prepareModels";
import type { ErrorInfo } from "./workflowReducer";

const READY_DELAY_MS = 600;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

interface Callbacks {
  notify: (message: string) => void;
  /** `deviceReady` is false when setup was skipped (debug), so the flow enforces Strict mode. */
  onReady: (deviceReady: boolean) => void;
  onError: (error: ErrorInfo) => void;
}

/** Downloads and prepares the on-device models; `downloading` is 0..1, or null when idle. */
export function useModelSetup({ notify, onReady, onError }: Callbacks) {
  const [downloading, setDownloading] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const readyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (readyTimerRef.current) clearTimeout(readyTimerRef.current);
    };
  }, []);

  async function startModel() {
    if (shouldSkipSetup()) {
      // Debug (localhost only): skip download; optionally simulate a ready device for mock tests.
      onReady(shouldSimulateDeviceReady());
      return;
    }
    abortRef.current?.abort();
    if (readyTimerRef.current) clearTimeout(readyTimerRef.current);
    const controller = new AbortController();
    abortRef.current = controller;

    setDownloading(0);
    try {
      await prepareOnDeviceModels({
        onProgress: (p) => setDownloading(p),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setDownloading(1);
      notify("Model ready");
      readyTimerRef.current = setTimeout(() => {
        if (!controller.signal.aborted) onReady(true);
      }, READY_DELAY_MS);
    } catch (e) {
      if (isAbort(e) || controller.signal.aborted) return;
      setDownloading(null);
      onError({ title: "Could not prepare this device.", hint: errMsg(e) });
    }
  }

  return { downloading, startModel };
}
