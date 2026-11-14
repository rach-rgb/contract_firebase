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
  buildStrictAgentModelParams,
  classifyParams,
  maskParams,
  type Perspective,
} from "./modelParams";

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

// Clause SCR classification: on-device only.
export const classifyModel = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_ON_DEVICE,
  onDeviceParams: classifyParams,
});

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

// Hybrid agent: cloud only, configured dynamically with allowed tools (or JSON schema when no tools).
export function createAgentModel(opts: {
  allowGetClause: boolean;
  allowAskDevice: boolean;
  perspective?: Perspective;
  allowedFunctionNames?: string[];
  model?: string;
}) {
  const inCloudParams =
    !opts.allowGetClause && !opts.allowAskDevice
      ? buildStrictAgentModelParams(opts.perspective ?? "MUTUAL", opts.model)
      : buildAgentModelParams(opts);
  return createCloudModel(inCloudParams);
}
