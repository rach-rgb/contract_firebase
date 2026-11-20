import { FunctionCallingMode, ThinkingLevel, type FunctionDeclaration } from "firebase/ai";
import { DEFAULT_PERSPECTIVE, type Perspective, DEFAULT_CONTRACT_TYPE } from "@/core/enums";
import {
  classifiableClauseTypes,
  classifiableIssueCodes,
  getContractPack,
  type PackPrompts,
} from "@/core/packs";
import {
  CHUNK_MAX_CHARS,
  CLOUD_MODEL,
  askDeviceSchema,
  budgets,
  classifySchema,
  maskSchema,
  reviewSchema,
  tools,
} from "./config";

/** The review's system prompt, chosen by what the model can do (see PackPrompts). */
export type AgentPrompt = keyof Pick<PackPrompts, "agent" | "agentStrict" | "agentStrictAskDevice">;

/** Model params in one place: used to build the models and shown in the debug panel. */
export const onDeviceCreate = {
  expectedInputs: [{ type: "text" as const, languages: budgets.onDevice.languages }],
  expectedOutputs: [{ type: "text" as const, languages: budgets.onDevice.languages }],
};

export const maskParams = {
  createOptions: onDeviceCreate,
  promptOptions: { responseConstraint: maskSchema },
};

/** Build a contract-type-specific classify schema from the ContractPack's clauseTypes and issueCodes. */
export function buildClassifySchema(contractType = DEFAULT_CONTRACT_TYPE) {
  const pack = getContractPack(contractType);
  const clauseTypes = classifiableClauseTypes(pack);
  const issueCodes = classifiableIssueCodes(pack);
  return {
    ...classifySchema,
    properties: {
      ...classifySchema.properties,
      clauses: {
        ...classifySchema.properties.clauses,
        items: {
          ...classifySchema.properties.clauses.items,
          properties: {
            ...classifySchema.properties.clauses.items.properties,
            clauseType: { type: "string", enum: clauseTypes },
            issueCode: { type: "string", enum: issueCodes },
          },
        },
      },
    },
  };
}

export function buildClassifyParams(contractType = DEFAULT_CONTRACT_TYPE) {
  return {
    createOptions: onDeviceCreate,
    promptOptions: { responseConstraint: buildClassifySchema(contractType) },
  };
}

export const classifyParams = buildClassifyParams(DEFAULT_CONTRACT_TYPE);

/** Build the on-device classify prompt: the ContractPack's prompt, clauseType definitions, then the clauses. */
export function buildClassifyPrompt(payload: string, contractType = DEFAULT_CONTRACT_TYPE): string {
  const pack = getContractPack(contractType);
  const types = classifiableClauseTypes(pack).map(
    (t) => `- ${t}: ${pack.clauseTypeDescriptions[t]}`,
  );
  return `${pack.prompts.classify}\n\nClause types:\n${types.join("\n")}\n\nClauses:\n${payload}`;
}

export const askDeviceParams = {
  createOptions: onDeviceCreate,
  promptOptions: { responseConstraint: askDeviceSchema },
};

/** Build the on-device verification prompt from the ContractPack's prompts, checkDescriptions, and budget. */
export function buildAskDevicePrompt(
  rawText: string,
  checkId: string,
  contractType = DEFAULT_CONTRACT_TYPE,
): string {
  const pack = getContractPack(contractType);
  const question = pack.checkDescriptions[checkId] ?? `Does this clause satisfy "${checkId}"?`;
  const excerpt = rawText.slice(0, CHUNK_MAX_CHARS);
  return `${pack.prompts.askDevice}\n\nQuestion (${checkId}): ${question}\n\nClause:\n${excerpt}`;
}

/**
 * On-device Strict review schema: caps `risks` at 3 items so the JSON output fits inside the
 * 256-token cross-platform on-device output budget. Any remaining SCR findings are restored
 * deterministically by `verifyReview`.
 */
export const strictOnDeviceReviewSchema = {
  ...reviewSchema,
  properties: {
    ...reviewSchema.properties,
    risks: {
      ...reviewSchema.properties.risks,
      maxItems: 3,
    },
  },
};

export function buildStrictOnDeviceParams(
  perspective: Perspective = DEFAULT_PERSPECTIVE,
  contractType = DEFAULT_CONTRACT_TYPE,
) {
  return {
    createOptions: {
      ...onDeviceCreate,
      initialPrompts: [
        {
          role: "system" as const,
          content: [
            {
              type: "text" as const,
              value: buildAgentSystemInstruction(perspective, "agentStrict", contractType),
            },
          ],
        },
      ],
    },
    promptOptions: { responseConstraint: strictOnDeviceReviewSchema },
  };
}

export function buildAgentDeclarations(opts: {
  allowGetClause: boolean;
  allowAskDevice: boolean;
  contractType?: string;
}): FunctionDeclaration[] {
  const pack = getContractPack(opts.contractType);
  const decls: FunctionDeclaration[] = [tools.submit_review as unknown as FunctionDeclaration];
  if (opts.allowGetClause) {
    decls.unshift(tools.get_clause as unknown as FunctionDeclaration);
  }
  if (opts.allowAskDevice) {
    const askDeviceTool = {
      ...tools.ask_device,
      parameters: {
        ...tools.ask_device.parameters,
        properties: {
          ...tools.ask_device.parameters.properties,
          checkId: {
            ...tools.ask_device.parameters.properties.checkId,
            enum: pack.checkIds,
          },
        },
      },
    };
    decls.unshift(askDeviceTool as unknown as FunctionDeclaration);
  }
  return decls;
}

/**
 * Static review context: the user's side and what each issue code means. Playbook remedies are
 * not sent; they are attached locally, so the model cannot copy one as an "issue".
 */
export function buildAgentSystemInstruction(
  perspective: Perspective = DEFAULT_PERSPECTIVE,
  prompt: AgentPrompt = "agent",
  contractType = DEFAULT_CONTRACT_TYPE,
): string {
  const pack = getContractPack(contractType);
  const lines = Object.entries(pack.issueDescriptions).map(
    ([issue, meaning]) => `- ${issue}: ${meaning}`,
  );
  return `${pack.prompts[prompt]}\n\n${pack.perspectiveLines[perspective]}\n\nIssue codes:\n${lines.join("\n")}`;
}

export function buildStrictAgentModelParams(
  perspective: Perspective = DEFAULT_PERSPECTIVE,
  model = CLOUD_MODEL,
  contractType = DEFAULT_CONTRACT_TYPE,
) {
  return {
    model,
    systemInstruction: buildAgentSystemInstruction(perspective, "agentStrict", contractType),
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

/**
 * Params of the tool-calling review. Without get_clause (Strict) the model can only ask the
 * device yes/no questions, so its prompt says it never sees clause text.
 */
export function buildAgentModelParams(opts: {
  allowGetClause: boolean;
  perspective?: Perspective;
  model?: string;
  contractType?: string;
}) {
  return {
    model: opts.model ?? CLOUD_MODEL,
    systemInstruction: buildAgentSystemInstruction(
      opts.perspective ?? DEFAULT_PERSPECTIVE,
      opts.allowGetClause ? "agent" : "agentStrictAskDevice",
      opts.contractType,
    ),
    generationConfig: {
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
        includeThoughts: false,
      },
    },
  };
}

export function buildAgentTurnToolsConfig(opts: {
  allowGetClause: boolean;
  allowAskDevice: boolean;
  allowedFunctionNames?: string[];
  contractType?: string;
}) {
  return {
    tools: [{ functionDeclarations: buildAgentDeclarations(opts) }],
    toolConfig: {
      functionCallingConfig: {
        mode: FunctionCallingMode.ANY,
        ...(opts.allowedFunctionNames ? { allowedFunctionNames: opts.allowedFunctionNames } : {}),
      },
    },
  };
}
