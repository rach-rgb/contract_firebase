/**
 * The on-device model of the Android app, behind the same `Generator` / `Initializable` port as the
 * browser's model. The WebView has no Prompt API, so the native `OnDeviceModel` plugin
 * (android/app/src/main/java/.../OnDeviceModelPlugin.kt) runs the Firebase AI Logic on-device SDK
 * in ONLY_ON_DEVICE mode. Text passed here stays in the app process: it never leaves the device.
 */
import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import {
  InferenceSource,
  type Content,
  type GenerateContentRequest,
  type OnDeviceParams,
  type SingleRequestOptions,
} from "firebase/ai";
import { CLOUD_MODEL } from "@/infra/config";
import type { GenerateResult, Generator, Initializable } from "@/infra/modelCalls";

/** Status names of the Firebase AI Logic on-device SDK, as the plugin reports them. */
export const NATIVE_STATUSES = ["UNAVAILABLE", "DOWNLOADABLE", "DOWNLOADING", "AVAILABLE"] as const;
export type NativeStatus = (typeof NATIVE_STATUSES)[number];

const STATUS_TO_AVAILABILITY: Record<NativeStatus, string> = {
  UNAVAILABLE: "unavailable",
  DOWNLOADABLE: "downloadable",
  DOWNLOADING: "downloading",
  AVAILABLE: "available",
};

interface OnDeviceModelPlugin {
  /** `modelName` is required by the SDK even on-device only; the cloud model is never called. */
  status(opts: { modelName: string }): Promise<{ status: NativeStatus }>;
  download(opts: { modelName: string }): Promise<void>;
  generate(opts: {
    prompt: string;
    modelName: string;
    responseSchema?: string;
  }): Promise<{ text: string }>;
  addListener(
    event: "downloadProgress",
    listener: (e: { progress: number }) => void,
  ): Promise<PluginListenerHandle>;
}

interface AppCheckPlugin {
  getLimitedUseToken(): Promise<{ token: string; expireTimeMillis: number }>;
}

const OnDeviceModel = registerPlugin<OnDeviceModelPlugin>("OnDeviceModel");
const NativeAppCheck = registerPlugin<AppCheckPlugin>("NativeAppCheck");

/** `availability()` in the Prompt API's words, so the setup diagnosis reads both the same way. */
export async function nativeAvailability(): Promise<string> {
  const { status } = await OnDeviceModel.status({ modelName: CLOUD_MODEL });
  return STATUS_TO_AVAILABILITY[status] ?? "unavailable";
}

/** A limited-use App Check token from the native provider (Play Integrity, or debug in debug builds). */
export async function nativeAppCheckToken() {
  const { token, expireTimeMillis } = await NativeAppCheck.getLimitedUseToken();
  return { token, expireTimeMillis };
}

const textOfContents = (contents: Content[]) =>
  contents
    .flatMap((c) => c.parts)
    .map((p) => ("text" in p && typeof p.text === "string" ? p.text : ""))
    .join("\n");

/** One prompt string: the system prompt of `createOptions` (if any) followed by the request text. */
export function buildNativePrompt(
  params: OnDeviceParams,
  request: string | GenerateContentRequest,
): string {
  const system = (params.createOptions?.initialPrompts ?? [])
    .filter((p) => p.role === "system")
    .flatMap((p) => p.content.map((c) => (typeof c.value === "string" ? c.value : "")))
    .join("\n");
  const user = typeof request === "string" ? request : textOfContents(request.contents);
  return system ? `${system}\n\n${user}` : user;
}

function timeoutError(): Error {
  const err = new Error("On-device request timed out");
  err.name = "TimeoutError";
  return err;
}

function withTimeout<T>(task: Promise<T>, ms: number | undefined): Promise<T> {
  if (!ms) return task;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(timeoutError()), ms);
    task.then(
      (v) => (clearTimeout(timer), resolve(v)),
      (e) => (clearTimeout(timer), reject(e)),
    );
  });
}

async function downloadWithProgress(onProgress?: (p: number) => void) {
  const handle = await OnDeviceModel.addListener("downloadProgress", (e) =>
    onProgress?.(e.progress),
  );
  try {
    await OnDeviceModel.download({ modelName: CLOUD_MODEL });
  } finally {
    await handle.remove();
  }
}

/** Build a native on-device model with the same params the browser model takes. */
export function createNativeOnDeviceModel(
  params: OnDeviceParams,
): Generator<GenerateResult> & Initializable {
  const schema = params.promptOptions?.responseConstraint;
  const responseSchema = schema === undefined ? undefined : JSON.stringify(schema);
  return {
    async generateContent(request, requestOptions?: SingleRequestOptions) {
      const prompt = buildNativePrompt(params, request);
      const { text } = await withTimeout(
        OnDeviceModel.generate({ prompt, modelName: CLOUD_MODEL, responseSchema }),
        requestOptions?.timeout,
      );
      return { response: { text: () => text, inferenceSource: InferenceSource.ON_DEVICE } };
    },
    async initializeDeviceModel(onProgress) {
      const availability = await nativeAvailability();
      if (availability === "available") {
        onProgress?.(1);
        return;
      }
      if (availability === "unavailable") {
        throw new Error("This phone can't run the on-device model.");
      }
      await downloadWithProgress(onProgress);
    },
  };
}
