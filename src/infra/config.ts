import budgets from "../../shared/budgets.json";
import contractTypes from "../../shared/contract-types.json";
import injectionPatterns from "../../shared/injection-patterns.json";
import rules from "../../shared/masking-rules.json";
import prompts from "../../shared/prompts.json";
import tools from "../../shared/tools.json";
import maskSchema from "../../shared/schemas/mask.json";
import askDeviceSchema from "../../shared/schemas/askDevice.json";
import classifySchema from "../../shared/schemas/classify.json";
import reviewSchema from "../../shared/schemas/review.json";

// Cloud model names: configurable via Vite env vars (Remote Config later).
export const CLOUD_MODEL = import.meta.env.VITE_CLOUD_MODEL || "gemini-3.5-flash-lite";
// Shown to users wherever the on-device model is named. The Web MVP runs Gemini Nano; Android and
// iOS name their own on-device model here (Remote Config later).
export const ON_DEVICE_MODEL_LABEL = "Gemini Nano";
export const CLOUD_FALLBACK_MODEL =
  import.meta.env.VITE_CLOUD_FALLBACK_MODEL || "gemini-4-hydrogen";

export {
  budgets,
  contractTypes,
  injectionPatterns,
  rules,
  prompts,
  tools,
  maskSchema,
  askDeviceSchema,
  classifySchema,
  reviewSchema,
};

/** Max characters of source text per on-device request (prompt reserve excluded). */
export const CHUNK_MAX_CHARS = Math.floor(
  (budgets.onDevice.commonInputTokens - budgets.onDevice.promptReserveTokens) *
    budgets.onDevice.charsPerToken,
);

/** Max total characters (system instruction + user payload) for an on-device request. */
export const ON_DEVICE_MAX_TOTAL_CHARS = Math.floor(
  budgets.onDevice.commonInputTokens * budgets.onDevice.charsPerToken,
);
