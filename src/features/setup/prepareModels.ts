import { askDeviceModel, classifyModel, maskModel } from "@/infra/firebase";
import { initModel, type Initializable } from "@/infra/modelCalls";
import { onDeviceCreate } from "@/infra/modelParams";

const DEFAULT_POLL_MS = 500;
const DEFAULT_TIMEOUT_MS = 10 * 60_000;

export interface ModelProbe {
  availability(options?: unknown): Promise<string>;
}

export interface PrepareModelsOptions {
  models?: {
    mask: Initializable;
    classify: Initializable;
    askDevice: Initializable;
  };
  probe?: ModelProbe;
  onProgress?: (progress: number) => void;
  pollIntervalMs?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Model download cancelled.", "AbortError"));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Model download cancelled.", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Model download cancelled.", "AbortError");
  }
}

/**
 * Trigger on-device model preparation and wait until the browser reports `"available"`.
 * Firebase AI's `initializeDeviceModel` starts the Chrome download without awaiting completion,
 * so this helper polls `LanguageModel.availability` until the download actually finishes.
 */
export async function prepareOnDeviceModels(opts: PrepareModelsOptions = {}): Promise<void> {
  const models = opts.models ?? {
    mask: maskModel,
    classify: classifyModel,
    askDevice: askDeviceModel,
  };
  const probe = opts.probe ?? (globalThis as { LanguageModel?: ModelProbe }).LanguageModel;
  const pollIntervalMs = opts.pollIntervalMs ?? DEFAULT_POLL_MS;
  const deadlineAt = Date.now() + (opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  let ready = false;

  await initModel("mask model", models.mask, (p) => {
    if (opts.signal?.aborted) return;
    opts.onProgress?.(ready ? 1 : Math.min(p, 0.99));
  });
  throwIfAborted(opts.signal);

  if (probe) {
    let state = await probe.availability(onDeviceCreate);
    while (state === "downloadable" || state === "downloading") {
      throwIfAborted(opts.signal);
      if (Date.now() >= deadlineAt) {
        throw new Error("Timed out waiting for the on-device model download.");
      }
      await sleep(pollIntervalMs, opts.signal);
      throwIfAborted(opts.signal);
      state = await probe.availability(onDeviceCreate);
    }
    if (state !== "available") {
      throw new Error("The on-device model could not be prepared on this device.");
    }
  }

  ready = true;
  await initModel("classify model", models.classify);
  throwIfAborted(opts.signal);
  await initModel("ask_device model", models.askDevice);
  throwIfAborted(opts.signal);
  opts.onProgress?.(1);
}
