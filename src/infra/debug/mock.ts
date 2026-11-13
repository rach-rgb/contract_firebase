import type { CallLabel } from "@/infra/modelCalls";

// ---- mock fixtures ---------------------------------------------------------------------------

export const MOCK_TEXT: Record<CallLabel, string> = {
  mask: JSON.stringify({ entities: [] }),
  cloud: JSON.stringify({
    summary: "[MOCK] Debug fixture. The model was not called.",
    risks: [
      {
        clauseRef: "Mock clause",
        severity: "MEDIUM",
        issue: "[MOCK] Example risk from a debug fixture.",
        suggestion: "Disable the mock switch to run the real model.",
      },
    ],
  }),
  fallback: JSON.stringify({ summary: "[MOCK] Debug fixture.", risks: [] }),
};
