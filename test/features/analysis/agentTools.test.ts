import { describe, expect, it, vi } from "vitest";
import { DOC_CLAUSE_ID } from "@/core/clauses";
import { getContractPack } from "@/core/packs";
import { createReceiptLog } from "@/features/analysis/receiptLog";
import {
  executeTool,
  parseAskDeviceResponse,
  type ToolContext,
} from "@/features/analysis/agentTools";

vi.mock("@/infra/firebase", () => ({ askDeviceModel: { generateContent: vi.fn() } }));

describe("parseAskDeviceResponse", () => {
  it("parses JSON answer and avoids NONE matching NO", () => {
    expect(parseAskDeviceResponse('{"answer":"YES"}')).toBe("YES");
    expect(parseAskDeviceResponse('{"answer":"NO"}')).toBe("NO");
    expect(parseAskDeviceResponse('{"clauseType":"OTHER","issueCode":"NONE"}')).toBe("UNCLEAR");
    expect(parseAskDeviceResponse("NONE")).toBe("UNCLEAR");
    expect(parseAskDeviceResponse("NO")).toBe("NO");
  });
});

describe("executeTool DOC guard", () => {
  const pack = getContractPack("nda");
  const makeCtx = (): ToolContext => ({
    scrMap: new Map(),
    maskedClauses: new Map(),
    rawClauses: new Map(),
    knownSecrets: [],
    canary: "CanaryCorp_000000",
    pack,
    allowGetClause: true,
    allowAskDevice: true,
    askDevice: vi.fn().mockResolvedValue("UNCLEAR"),
    checkAnswers: [],
    deadlineAt: Date.now() + 10_000,
    log: createReceiptLog({
      mode: "standard",
      totalBytesSent: 0,
      totalCanaryHits: 0,
      clausesSent: 0,
      totalClauses: 0,
      entries: [],
    }),
    used: { getClause: 0, askDevice: 0 },
  });

  it("returns an explicit whole-document message for DOC in get_clause and ask_device", async () => {
    const ctx = makeCtx();
    const getOutcome = await executeTool(
      { name: "get_clause", args: { clauseId: DOC_CLAUSE_ID } },
      ctx,
    );
    expect(getOutcome.response.error).toContain("whole document");

    const askOutcome = await executeTool(
      { name: "ask_device", args: { clauseId: DOC_CLAUSE_ID, checkId: pack.checkIds[0] } },
      ctx,
    );
    expect(askOutcome.response).toMatchObject({
      answer: "UNCLEAR",
      note: expect.stringContaining("whole document"),
    });
  });
});
