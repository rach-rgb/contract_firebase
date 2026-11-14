import type { CallLabel } from "@/infra/modelCalls";
import cloud from "./fixtures/cloud.json";
import fallback from "./fixtures/fallback.json";
import mask from "./fixtures/mask.json";

/**
 * Mock responses captured from real calls on the fictional sample NDA (see
 * `features/upload/sample.ts`). Only the model output, token usage and version are kept;
 * opaque fields such as `thoughtSignature` are dropped.
 */
interface Fixture {
  output: unknown;
  inferenceSource?: string;
  modelVersion?: string;
  finishReason?: string;
  usageMetadata?: Record<string, unknown>;
}

const FIXTURES: Record<CallLabel, Fixture> = {
  mask,
  classify: { output: { clauses: [] }, inferenceSource: "ON_DEVICE" },
  ask_device: { output: { answer: "UNCLEAR" }, inferenceSource: "ON_DEVICE" },
  agent: {
    output: {
      functionCall: {
        name: "submit_review",
        args: { risks: cloud.output.risks },
      },
    },
    inferenceSource: "IN_CLOUD",
  },
  cloud,
  fallback,
};

export interface MockResponse {
  text: string;
  inferenceSource?: string;
  modelVersion?: string;
  usageMetadata?: Record<string, unknown>;
  /** Full response in the shape the real call would produce, for the debug panel. */
  rawResponse: string;
}

export function mockResponse(label: CallLabel): MockResponse {
  const { output, inferenceSource, modelVersion, finishReason, usageMetadata } = FIXTURES[label];
  const text = JSON.stringify(output);
  const candidate = {
    content: { parts: [{ text }], role: "model" },
    ...(finishReason && { finishReason, index: 0 }),
  };
  const rawResponse = JSON.stringify(
    { candidates: [candidate], usageMetadata, modelVersion, inferenceSource },
    null,
    2,
  );
  return { text, inferenceSource, modelVersion, usageMetadata, rawResponse };
}
