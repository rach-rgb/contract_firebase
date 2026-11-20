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
const AGENT_PROMPTS = ["agent", "agentStrict", "agentStrictAskDevice"] as const;
const CONTRACT_TYPES = ["nda", "msa"] as const;

describe("buildAgentSystemInstruction", () => {
  it.each(perspectives)("never sends playbook remedies to the cloud (%s)", (perspective) => {
    for (const prompt of AGENT_PROMPTS) {
      const text = buildAgentSystemInstruction(perspective, prompt);
      for (const entry of Object.values(getContractPack("nda").playbook)) {
        for (const line of Object.values(entry)) expect(text).not.toContain(line);
      }
    }
  });

  it("defines every issue code and states the user's side", () => {
    const text = buildAgentSystemInstruction("RECEIVING", "agentStrict");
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

  it.each(CONTRACT_TYPES)(
    "gives a Strict tool loop a prompt that offers only ask_device (%s)",
    (contractType) => {
      const prompts = getContractPack(contractType).prompts;
      const strict = buildAgentModelParams({ allowGetClause: false, contractType });
      expect(strict.systemInstruction.startsWith(prompts.agentStrictAskDevice)).toBe(true);
      expect(prompts.agentStrictAskDevice).toContain("You cannot see clause text");
      expect(prompts.agentStrictAskDevice).toContain("submit_review");
      expect(prompts.agentStrictAskDevice).not.toContain("get_clause");

      const standard = buildAgentModelParams({ allowGetClause: true, contractType });
      expect(standard.systemInstruction.startsWith(prompts.agent)).toBe(true);
    },
  );

  it("defines agent tools per-turn via buildAgentTurnToolsConfig without duplicating on model params", () => {
    const modelParams = buildAgentModelParams({ allowGetClause: true, perspective: "MUTUAL" });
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
