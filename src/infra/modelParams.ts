import { FunctionCallingMode, ThinkingLevel, type FunctionDeclaration } from "firebase/ai";
import {
  CLOUD_MODEL,
  analysisSchema,
  askDeviceSchema,
  budgets,
  classifySchema,
  fallbackSchema,
  maskSchema,
  prompts,
  tools,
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

export const classifyParams = {
  createOptions: onDeviceCreate,
  promptOptions: { responseConstraint: classifySchema },
};

export const askDeviceParams = {
  createOptions: onDeviceCreate,
  promptOptions: { responseConstraint: askDeviceSchema },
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

export function buildAgentDeclarations(opts: {
  allowGetClause: boolean;
  allowAskDevice: boolean;
}): FunctionDeclaration[] {
  const decls: FunctionDeclaration[] = [
    tools.get_playbook as unknown as FunctionDeclaration,
    tools.submit_review as unknown as FunctionDeclaration,
  ];
  if (opts.allowGetClause) {
    decls.unshift(tools.get_clause as unknown as FunctionDeclaration);
  }
  if (opts.allowAskDevice) {
    decls.unshift(tools.ask_device as unknown as FunctionDeclaration);
  }
  return decls;
}

export function buildAgentModelParams(opts: {
  allowGetClause: boolean;
  allowAskDevice: boolean;
  allowedFunctionNames?: string[];
}) {
  const functionDeclarations = buildAgentDeclarations(opts);
  return {
    model: CLOUD_MODEL,
    systemInstruction: prompts.agent,
    generationConfig: {
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
        includeThoughts: true,
      },
    },
    tools: [{ functionDeclarations }],
    toolConfig: {
      functionCallingConfig: {
        mode: FunctionCallingMode.ANY,
        ...(opts.allowedFunctionNames ? { allowedFunctionNames: opts.allowedFunctionNames } : {}),
      },
    },
  };
}
