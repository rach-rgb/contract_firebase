import budgets from "../../shared/budgets.json";
import contractTypes from "../../shared/contract-types.json";
import playbook from "../../shared/playbook.json";
import rules from "../../shared/masking-rules.json";
import prompts from "../../shared/prompts.json";
import scr from "../../shared/scr.json";
import tools from "../../shared/tools.json";
import maskSchema from "../../shared/schemas/mask.json";
import analysisSchema from "../../shared/schemas/analysis.json";
import askDeviceSchema from "../../shared/schemas/askDevice.json";
import classifySchema from "../../shared/schemas/classify.json";
import fallbackSchema from "../../shared/schemas/fallback.json";

// Cloud model name: a constant in the Web MVP (Remote Config later).
export const CLOUD_MODEL = "gemini-3.8-flash";

export {
  budgets,
  contractTypes,
  playbook,
  rules,
  prompts,
  scr,
  tools,
  maskSchema,
  analysisSchema,
  askDeviceSchema,
  classifySchema,
  fallbackSchema,
};

/** Max characters of source text per on-device request (prompt reserve excluded). */
export const CHUNK_MAX_CHARS = Math.floor(
  (budgets.onDevice.commonInputTokens - budgets.onDevice.promptReserveTokens) *
    budgets.onDevice.charsPerToken,
);
