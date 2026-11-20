import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  type ModelParams,
} from "firebase/ai";
import {
  askDeviceParams,
  buildAgentModelParams,
  buildClassifyParams,
  buildStrictAgentModelParams,
  buildStrictOnDeviceParams,
  maskParams,
} from "./modelParams";
import { DEFAULT_PERSPECTIVE, type Perspective, DEFAULT_CONTRACT_TYPE } from "@/core/enums";

export const firebaseConfigured = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID,
);

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});

// App Check is required even for the MVP (public URL).
// Use the literal `import.meta.env.*` form so Vite strips this branch (and the token) from prod builds.
if (import.meta.env.DEV) {
  (
    self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean }
  ).FIREBASE_APPCHECK_DEBUG_TOKEN = import.meta.env.VITE_APP_CHECK_DEBUG_TOKEN || true;
}
if (import.meta.env.VITE_APP_CHECK_SITE_KEY) {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(import.meta.env.VITE_APP_CHECK_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
}

const ai = getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: true });

// Masking: ON-DEVICE ONLY. Never PREFER_ON_DEVICE - it would leak raw text to the cloud.
export const maskModel = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_ON_DEVICE,
  onDeviceParams: maskParams,
});

// Clause SCR classification: on-device only, keyed by contract type so schema enums match.
const classifyModels = new Map<string, ReturnType<typeof getGenerativeModel>>();

export function createClassifyModel(contractType = DEFAULT_CONTRACT_TYPE) {
  const existing = classifyModels.get(contractType);
  if (existing) return existing;
  const model = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: buildClassifyParams(contractType),
  });
  classifyModels.set(contractType, model);
  return model;
}

export const classifyModel = createClassifyModel(DEFAULT_CONTRACT_TYPE);

// On-device yes/no/unclear verification for ask_device tool.
export const askDeviceModel = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_ON_DEVICE,
  onDeviceParams: askDeviceParams,
});

// Generic cloud model builder (used by hybrid agent and dev latency probe).
export function createCloudModel(inCloudParams: ModelParams) {
  return getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams,
  });
}

// Hybrid agent: cloud only for tool-calling turns; PREFER_IN_CLOUD for Strict 1-shot review when
// the on-device model is ready and the SCR payload fits within the on-device token budget.
export function createAgentModel(opts: {
  allowGetClause: boolean;
  allowAskDevice: boolean;
  perspective?: Perspective;
  model?: string;
  preferOnDevice?: boolean;
  contractType?: string;
}) {
  // No tools at all: one JSON answer from the SCR (Strict without on-device checks).
  const oneShot = !opts.allowGetClause && !opts.allowAskDevice;
  const perspective = opts.perspective ?? DEFAULT_PERSPECTIVE;
  const inCloudParams = oneShot
    ? buildStrictAgentModelParams(perspective, opts.model, opts.contractType)
    : buildAgentModelParams(opts);
  if (oneShot && opts.preferOnDevice) {
    return getGenerativeModel(ai, {
      mode: InferenceMode.PREFER_IN_CLOUD,
      inCloudParams,
      onDeviceParams: buildStrictOnDeviceParams(perspective, opts.contractType),
    });
  }
  return createCloudModel(inCloudParams);
}

// Direct on-device Strict review model, used when a cloud timeout (AbortError) bypasses SDK fallback.
export function createStrictOnDeviceModel(
  perspective: Perspective = DEFAULT_PERSPECTIVE,
  contractType = DEFAULT_CONTRACT_TYPE,
) {
  return getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: buildStrictOnDeviceParams(perspective, contractType),
  });
}
