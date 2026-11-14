/**
 * The only way app code calls a model. Production passes straight through to the SDK.
 * Local debug tooling (lib/debug) can install hooks to trace or mock calls, so domain
 * code (masking, analysis, setup) never depends on debug code.
 */
import type {
  Content,
  FunctionCall,
  GenerateContentRequest,
  Part,
  SingleRequestOptions,
  StartChatParams,
} from "firebase/ai";

export type CallLabel = "mask" | "classify" | "ask_device" | "agent" | "cloud" | "fallback";

export interface GenerateResult {
  response: {
    text(): string;
    functionCalls?: () => FunctionCall[] | undefined;
    candidates?: Array<{ content: Content; finishReason?: string }>;
    usageMetadata?: unknown;
    inferenceSource?: string;
  };
}
export interface Generator<R extends GenerateResult> {
  generateContent(
    request: string | GenerateContentRequest,
    requestOptions?: SingleRequestOptions,
  ): Promise<R>;
}
export interface ChatSessionLike<R extends GenerateResult = GenerateResult> {
  sendMessage(request: string | Array<string | Part>): Promise<R>;
  getHistory(): Promise<Content[]>;
}
export interface ChatCapable<R extends GenerateResult = GenerateResult> {
  startChat(params?: StartChatParams): ChatSessionLike<R>;
}
export interface Initializable {
  initializeDeviceModel(onDownloadProgress?: (p: number) => void): Promise<void>;
}

export interface ModelCallHooks {
  generate<R extends GenerateResult>(
    label: CallLabel,
    model: Generator<R>,
    request: string | GenerateContentRequest,
    configured?: Record<string, unknown>,
    requestOptions?: SingleRequestOptions,
  ): Promise<R>;
  init(name: string, model: Initializable, onProgress?: (p: number) => void): Promise<void>;
}

let hooks: ModelCallHooks | null = null;
export const setModelCallHooks = (h: ModelCallHooks | null) => {
  hooks = h;
};

/** `model.generateContent(request, requestOptions)`. `configured` is only used for debug display. */
export function generate<R extends GenerateResult>(
  label: CallLabel,
  model: Generator<R>,
  request: string | GenerateContentRequest,
  configured?: Record<string, unknown>,
  requestOptions?: SingleRequestOptions,
): Promise<R> {
  return hooks
    ? hooks.generate(label, model, request, configured, requestOptions)
    : model.generateContent(request, requestOptions);
}

/** Download/prepare an on-device model. */
export function initModel(
  name: string,
  model: Initializable,
  onProgress?: (p: number) => void,
): Promise<void> {
  return hooks ? hooks.init(name, model, onProgress) : model.initializeDeviceModel(onProgress);
}
