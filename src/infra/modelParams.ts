import { FunctionCallingMode, ThinkingLevel, type FunctionDeclaration } from "firebase/ai";
import {
  CLOUD_MODEL,
  analysisSchema,
  askDeviceSchema,
  budgets,
  classifySchema,
  fallbackSchema,
  maskSchema,
  playbook,
  prompts,
  reviewSchema,
  tools,
} from "./config";

export type Perspective = "MUTUAL" | "DISCLOSING" | "RECEIVING";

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
  const decls: FunctionDeclaration[] = [tools.submit_review as unknown as FunctionDeclaration];
  if (opts.allowGetClause) {
    decls.unshift(tools.get_clause as unknown as FunctionDeclaration);
  }
  if (opts.allowAskDevice) {
    decls.unshift(tools.ask_device as unknown as FunctionDeclaration);
  }
  return decls;
}

/** Build static playbook context for the chosen perspective so get_playbook round-trips are unneeded. */
export function buildAgentSystemInstruction(
  perspective: Perspective = "MUTUAL",
  strict = false,
): string {
  const col = perspective === "MUTUAL" ? "standard" : perspective;
  const lines = Object.entries(playbook as Record<string, Record<string, string>>).map(
    ([issue, entry]) => `- ${issue}: ${entry[col] ?? entry.standard}`,
  );
  const basePrompt = strict ? prompts.agentStrict : prompts.agent;
  return `${basePrompt}\n\nPlaybook (${perspective}):\n${lines.join("\n")}`;
}

export function buildStrictAgentModelParams(
  perspective: Perspective = "MUTUAL",
  model = CLOUD_MODEL,
) {
  return {
    model,
    systemInstruction: buildAgentSystemInstruction(perspective, true),
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: reviewSchema,
      maxOutputTokens: 4096,
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
        includeThoughts: false,
      },
    },
  };
}

export function buildAgentModelParams(opts: {
  allowGetClause: boolean;
  allowAskDevice: boolean;
  perspective?: Perspective;
  allowedFunctionNames?: string[];
  model?: string;
}) {
  const functionDeclarations = buildAgentDeclarations(opts);
  return {
    model: opts.model ?? CLOUD_MODEL,
    systemInstruction: buildAgentSystemInstruction(opts.perspective ?? "MUTUAL"),
    generationConfig: {
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
        includeThoughts: false,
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
