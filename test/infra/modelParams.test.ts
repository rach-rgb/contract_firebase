import { describe, expect, it } from "vitest";
import { playbook, scr } from "@/infra/config";
import { buildAgentSystemInstruction } from "@/infra/modelParams";

const perspectives = ["MUTUAL", "DISCLOSING", "RECEIVING"] as const;

describe("buildAgentSystemInstruction", () => {
  it.each(perspectives)("never sends playbook remedies to the cloud (%s)", (perspective) => {
    for (const strict of [true, false]) {
      const text = buildAgentSystemInstruction(perspective, strict);
      for (const entry of Object.values(playbook as Record<string, Record<string, string>>)) {
        for (const line of Object.values(entry)) expect(text).not.toContain(line);
      }
    }
  });

  it("defines every issue code and states the user's side", () => {
    const text = buildAgentSystemInstruction("RECEIVING", true);
    for (const [code, meaning] of Object.entries(scr.issueDescriptions)) {
      expect(text).toContain(`- ${code}: ${meaning}`);
    }
    expect(text).toContain("The user is the Receiving Party");
  });
});
