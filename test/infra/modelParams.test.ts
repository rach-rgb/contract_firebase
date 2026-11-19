import { describe, expect, it } from "vitest";
import { getContractPack } from "@/core/packs";
import { CHUNK_MAX_CHARS } from "@/infra/config";
import {
  buildAgentModelParams,
  buildAgentSystemInstruction,
  buildAgentTurnToolsConfig,
  buildAskDevicePrompt,
  buildStrictOnDeviceParams,
  strictOnDeviceReviewSchema,
} from "@/infra/modelParams";

const perspectives = ["MUTUAL", "DISCLOSING", "RECEIVING"] as const;

describe("buildAgentSystemInstruction", () => {
  it.each(perspectives)("never sends playbook remedies to the cloud (%s)", (perspective) => {
    for (const strict of [true, false]) {
      const text = buildAgentSystemInstruction(perspective, strict);
      for (const entry of Object.values(getContractPack("nda").playbook)) {
        for (const line of Object.values(entry)) expect(text).not.toContain(line);
      }
    }
  });

  it("defines every issue code and states the user's side", () => {
    const text = buildAgentSystemInstruction("RECEIVING", true);
    for (const [code, meaning] of Object.entries(getContractPack("nda").issueDescriptions)) {
      expect(text).toContain(`- ${code}: ${meaning}`);
    }
    expect(text).toContain("The user is the Receiving Party");
  });

  it("caps on-device Strict review schema at 3 risks to fit the 256-token output budget", () => {
    expect(strictOnDeviceReviewSchema.properties.risks.maxItems).toBe(3);
    const params = buildStrictOnDeviceParams("DISCLOSING");
    expect(params.promptOptions.responseConstraint).toBe(strictOnDeviceReviewSchema);
    expect(params.createOptions.initialPrompts[0].role).toBe("system");
  });

  it("builds ask_device prompt from shared prompts, checkDescriptions, and CHUNK_MAX_CHARS budget", () => {
    const longClause = "A".repeat(CHUNK_MAX_CHARS + 500);
    const prompt = buildAskDevicePrompt(longClause, "HAS_RESIDUALS_EXCEPTION");
    expect(prompt).toContain(getContractPack("nda").prompts.askDevice);
    expect(prompt).toContain(getContractPack("nda").checkDescriptions.HAS_RESIDUALS_EXCEPTION);
    expect(prompt).toContain("A".repeat(CHUNK_MAX_CHARS));
    expect(prompt).not.toContain("A".repeat(CHUNK_MAX_CHARS + 1));
  });

  it("defines agent tools per-turn via buildAgentTurnToolsConfig without duplicating on model params", () => {
    const modelParams = buildAgentModelParams({ perspective: "MUTUAL" });
    expect("tools" in modelParams).toBe(false);
    expect("toolConfig" in modelParams).toBe(false);

    const turnTools = buildAgentTurnToolsConfig({
      allowGetClause: true,
      allowAskDevice: true,
      allowedFunctionNames: ["ask_device"],
    });
    expect(turnTools.tools[0].functionDeclarations.map((d) => d.name)).toEqual([
      "ask_device",
      "get_clause",
      "submit_review",
    ]);
    expect(turnTools.toolConfig.functionCallingConfig.allowedFunctionNames).toEqual(["ask_device"]);
  });
});
