import { FunctionCallingMode, ThinkingLevel, type FunctionDeclaration } from "firebase/ai";
import {
  CHUNK_MAX_CHARS,
  CLOUD_MODEL,
  askDeviceSchema,
  budgets,
  classifySchema,
  maskSchema,
  prompts,
  reviewSchema,
  scr,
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

/** Build the on-device verification prompt from shared prompts, check descriptions, and token budget. */
export function buildAskDevicePrompt(rawText: string, checkId: string): string {
  const descriptions = (scr as { checkDescriptions?: Record<string, string> }).checkDescriptions;
  const question = descriptions?.[checkId] ?? `Does this NDA clause satisfy "${checkId}"?`;
  const excerpt = rawText.slice(0, CHUNK_MAX_CHARS);
  return `${prompts.askDevice}\n\nQuestion (${checkId}): ${question}\n\nClause:\n${excerpt}`;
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

export function buildStrictOnDeviceParams(perspective: Perspective = "MUTUAL") {
  return {
    createOptions: {
      ...onDeviceCreate,
      initialPrompts: [
        {
          role: "system" as const,
          content: [
            {
              type: "text" as const,
              value: buildAgentSystemInstruction(perspective, true),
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

const PERSPECTIVE_LINES: Record<Perspective, string> = {
  MUTUAL: "Both parties disclose and receive; judge risks for both sides.",
  DISCLOSING: "The user is the Disclosing Party; judge risks from that side.",
  RECEIVING: "The user is the Receiving Party; judge risks from that side.",
};

/**
 * Static review context: the user's side and what each issue code means. Playbook remedies are
 * not sent; they are attached locally, so the model cannot copy one as an "issue".
 */
export function buildAgentSystemInstruction(
  perspective: Perspective = "MUTUAL",
  strict = false,
): string {
  const lines = Object.entries(scr.issueDescriptions as Record<string, string>).map(
    ([issue, meaning]) => `- ${issue}: ${meaning}`,
  );
  const basePrompt = strict ? prompts.agentStrict : prompts.agent;
  return `${basePrompt}\n\n${PERSPECTIVE_LINES[perspective]}\n\nIssue codes:\n${lines.join("\n")}`;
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

export function buildAgentModelParams(opts: { perspective?: Perspective; model?: string }) {
  return {
    model: opts.model ?? CLOUD_MODEL,
    systemInstruction: buildAgentSystemInstruction(opts.perspective ?? "MUTUAL"),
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
