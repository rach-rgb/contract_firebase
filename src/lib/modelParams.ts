import {
  CLOUD_MODEL,
  analysisSchema,
  budgets,
  fallbackSchema,
  maskSchema,
  prompts,
} from "./config";

/** Model params in one place: used to build the models and shown in the debug panel. */
export const onDeviceCreate = {
  expectedInputs: [{ type: "text" as const, languages: budgets.onDevice.languages }],
  expectedOutputs: [{ type: "text" as const, languages: budgets.onDevice.languages }],
};

export const maskParams = {
  createOptions: onDeviceCreate,
  promptOptions: { responseConstraint: maskSchema },
};

export const fallbackParams = {
  createOptions: onDeviceCreate,
  promptOptions: { responseConstraint: fallbackSchema },
};

export const cloudParams = {
  model: CLOUD_MODEL,
  systemInstruction: prompts.analyze,
  generationConfig: {
    responseMimeType: "application/json",
    responseJsonSchema: analysisSchema,
  },
};
