import type { CallLabel } from "@/infra/modelCalls";
import agent from "./fixtures/agent.json";
import classify from "./fixtures/classify.json";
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
  classify,
  ask_device: { output: { answer: "UNCLEAR" }, inferenceSource: "on_device" },
  agent,
};

export interface MockResponse {
  text: string;
  inferenceSource?: string;
  modelVersion?: string;
  usageMetadata?: Record<string, unknown>;
  /** Set when the mock is a tool call (the agent), so the loop sees it as one. */
  functionCall?: { name: string; args: Record<string, unknown> };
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
  const functionCall = (output as { functionCall?: MockResponse["functionCall"] }).functionCall;
  return { text, inferenceSource, modelVersion, usageMetadata, functionCall, rawResponse };
}
