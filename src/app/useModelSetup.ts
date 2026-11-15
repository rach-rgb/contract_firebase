import { useState } from "react";
import { shouldSkipSetup } from "@/infra/debug";
import { initModel } from "@/infra/modelCalls";
import { askDeviceModel, classifyModel, maskModel } from "@/infra/firebase";
import type { ErrorInfo } from "./workflowReducer";

const READY_DELAY_MS = 600;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface Callbacks {
  notify: (message: string) => void;
  /** `deviceReady` is false when setup was skipped (debug), so the flow enforces Strict mode. */
  onReady: (deviceReady: boolean) => void;
  onError: (error: ErrorInfo) => void;
}

/** Downloads and prepares the on-device models; `downloading` is 0..1, or null when idle. */
export function useModelSetup({ notify, onReady, onError }: Callbacks) {
  const [downloading, setDownloading] = useState<number | null>(null);

  async function startModel() {
    if (shouldSkipSetup()) {
      // Debug (localhost only): skip the on-device model download.
      onReady(false);
      return;
    }
    setDownloading(0);
    try {
      await initModel("mask model", maskModel, (p) => setDownloading(p));
      await initModel("classify model", classifyModel);
      await initModel("ask_device model", askDeviceModel);
      setDownloading(1);
      notify("Model ready");
      setTimeout(() => onReady(true), READY_DELAY_MS);
    } catch (e) {
      setDownloading(null);
      onError({ title: "Could not prepare the on-device model.", hint: errMsg(e) });
    }
  }

  return { downloading, startModel };
}
