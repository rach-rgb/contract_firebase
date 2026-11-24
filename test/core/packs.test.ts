import { describe, expect, it, vi } from "vitest";
import { splitClauses } from "@/core/clauses";
import { assessContractDocument } from "@/core/contractGate";
import { buildKeywordScr, missingProtections } from "@/core/missingProtections";
import { SEVERITIES } from "@/core/enums";
import { getContractPack } from "@/core/packs";
import { runHybridAgent } from "@/features/analysis/agent";
import { verifyReview } from "@/features/analysis/verify";
import { getSampleContract } from "@/features/upload/sample";
import {
  buildAgentDeclarations,
  buildAgentSystemInstruction,
  buildAskDevicePrompt,
  buildClassifyPrompt,
  buildClassifySchema,
} from "@/infra/modelParams";

vi.mock("@/infra/firebase", () => ({
  askDeviceModel: { generateContent: vi.fn() },
  classifyModel: { generateContent: vi.fn() },
  createClassifyModel: vi.fn(),
  createAgentModel: vi.fn(),
  createCloudModel: vi.fn(),
  createStrictOnDeviceModel: vi.fn(),
}));

const SAMPLE_MSA = `MASTER SERVICES AGREEMENT

This Master Services Agreement is entered into between Acme Cloud Services, Inc. ("Service Provider") and Horizon Retail LLC ("Customer").

1. Scope of Services and Deliverables
Service Provider shall perform consulting services and deliver milestones under each Statement of Work. Service Provider may change the scope or fees at any time in its sole discretion.

2. Fees and Payment Terms
Customer shall pay all invoices within 30 days. Overdue amounts accrue a late fee of 5% per month and Provider may suspend services immediately without notice.

3. Warranties and Liability
All services are provided "AS IS" without warranty of any kind. Customer shall face unlimited liability for any claim arising under this Agreement.

4. Term and Termination
This Agreement shall automatically renew for successive 2-year terms and Provider may terminate for convenience immediately without prior notice.`;

describe("Contract Packs (NDA & MSA)", () => {
  it("loads distinct NDA and MSA packs and falls back to NDA for unknown ids", () => {
    const nda = getContractPack("nda");
    const msa = getContractPack("msa");
    expect(nda.id).toBe("nda");
    expect(msa.id).toBe("msa");
    expect(getContractPack("unknown").id).toBe("nda");
    expect(msa.issueCodes).toContain("UNCAPPED_LIABILITY");
    expect(msa.checkIds).toContain("HAS_LIABILITY_CAP");
  });

  it.each(["nda", "msa"])("%s pack defines every clauseType and checkId", (id) => {
    const pack = getContractPack(id);
    expect(Object.keys(pack.clauseTypeDescriptions).sort()).toEqual([...pack.clauseTypes].sort());
    expect(Object.keys(pack.checkDescriptions).sort()).toEqual([...pack.checkIds].sort());
  });

  it.each(["nda", "msa"])(
    "%s pack's checkFindings name real checks, issues and severities",
    (id) => {
      const pack = getContractPack(id);
      for (const [checkId, finding] of Object.entries(pack.checkFindings)) {
        expect(pack.checkIds).toContain(checkId);
        expect(pack.issueCodes).toContain(finding.issueCode);
        expect(SEVERITIES).toContain(finding.severity);
      }
    },
  );

  it("gates MSA documents with assessContractDocument and blocks resumes/invoices", () => {
    const clauses = splitClauses(SAMPLE_MSA);
    const pass = assessContractDocument(SAMPLE_MSA, clauses.length, "msa");
    expect(pass.status).toBe("pass");

    const block = assessContractDocument(
      "CURRICULUM VITAE\nWork Experience: 5 years software engineering.\nEducation: BS CS",
      1,
      "msa",
    );
    expect(block.status).toBe("block");

    const sampleMsa = getSampleContract("msa");
    expect(sampleMsa.name).toBe("Sample MSA");
    expect(
      assessContractDocument(sampleMsa.text, splitClauses(sampleMsa.text).length, "msa").status,
    ).toBe("pass");
  });

  it("extracts MSA keyword SCR findings and missing whole-document protections", () => {
    const clauses = splitClauses(SAMPLE_MSA);
    const scr = buildKeywordScr(clauses, "msa");
    const codes = scr.map((c) => c.issueCode);

    expect(codes).toContain("UNILATERAL_AMENDMENT");
    expect(codes).toContain("EXCESSIVE_LATE_FEES");
    expect(codes).toContain("BROAD_WARRANTY_DISCLAIMER");
    expect(codes).toContain("UNCAPPED_LIABILITY");
    expect(codes).toContain("AUTO_RENEWAL_TRAP");
    expect(codes).toContain("TERMINATION_WITHOUT_CAUSE_NO_NOTICE");
    // Missing whole-document protections for MSA
    expect(missingProtections(SAMPLE_MSA, "msa")).toEqual([
      "MISSING_LIABILITY_CAP",
      "NO_CONSEQUENTIAL_DAMAGES_WAIVER",
      "NO_PREEXISTING_IP_CARVEOUT",
    ]);
  });

  it("injects MSA enums into classify schema, ask_device tool declaration, and prompts", () => {
    const schema = buildClassifySchema("msa");
    const itemProps = schema.properties.clauses.items.properties;
    expect(itemProps.clauseType.enum).toContain("SCOPE_SERVICES");
    expect(itemProps.clauseType.enum).not.toContain("DOCUMENT");
    expect(itemProps.issueCode.enum).toContain("UNCAPPED_LIABILITY");
    expect(itemProps.issueCode.enum).not.toContain("PROMPT_INJECTION_DETECTED");

    const decls = buildAgentDeclarations({
      allowGetClause: false,
      allowAskDevice: true,
      contractType: "msa",
    });
    const askDecl = decls.find((d) => d.name === "ask_device") as unknown as {
      parameters: { properties: { checkId: { enum: string[] } } };
    };
    expect(askDecl.parameters.properties.checkId.enum).toContain("HAS_LIABILITY_CAP");

    const classifyPrompt = buildClassifyPrompt("[C1] Fees are due in 30 days.", "msa");
    expect(classifyPrompt).toContain(
      `- PAYMENT: ${getContractPack("msa").clauseTypeDescriptions.PAYMENT}`,
    );
    expect(classifyPrompt).not.toContain("- DOCUMENT:");

    const sys = buildAgentSystemInstruction("DISCLOSING", "agent", "msa");
    expect(sys).toContain("Master Services Agreement (MSA)");
    expect(sys).toContain("Customer / Client");
    expect(sys).toContain("UNCAPPED_LIABILITY:");

    const askPrompt = buildAskDevicePrompt(
      "Liability is capped at 12 months fees.",
      "HAS_LIABILITY_CAP",
      "msa",
    );
    expect(askPrompt).toContain(getContractPack("msa").checkDescriptions.HAS_LIABILITY_CAP);
  });

  it("runs Hybrid Agent and Verifier end-to-end with the MSA pack", async () => {
    const clauses = splitClauses(SAMPLE_MSA);
    const scrClauses = buildKeywordScr(clauses, "msa");

    const { analysis, receipt } = await runHybridAgent({
      scrClauses,
      maskedClauses: new Map(),
      rawClauses: new Map(clauses.map((c) => [c.clauseId, c.text])),
      knownSecrets: [],
      contractType: "msa",
      mode: "strict",
      perspective: "DISCLOSING",
      deviceReady: true,
      askDeviceFn: vi.fn().mockResolvedValue("NO"),
      createModel: () => ({
        generateContent: vi.fn().mockResolvedValue({
          response: {
            text: () => "",
            functionCalls: () => [
              {
                name: "submit_review",
                args: {
                  risks: [
                    {
                      clauseId: "C4",
                      clauseRef: "3. Warranties and Liability",
                      issueCode: "UNCAPPED_LIABILITY",
                      severity: "HIGH",
                      evidence: "SCR",
                      issue: "Customer faces unlimited liability.",
                    },
                  ],
                },
              },
            ],
            candidates: [{ content: { role: "model", parts: [] } }],
          },
        }),
      }),
    });

    expect(analysis.source).toBe("cloud");
    expect(receipt.clausesSent).toBe(0);
    const uncapped = analysis.risks.find((r) => r.issueCode === "UNCAPPED_LIABILITY");
    expect(uncapped?.suggestion).toContain("Maintain uncapped liability only for Provider's IP");

    // Direct verifyReview check for MSA
    const check = verifyReview([], {
      scrClauses,
      perspective: "RECEIVING",
      entries: [],
      contractType: "msa",
    });
    expect(check.risks.some((r) => r.issueCode === "MISSING_LIABILITY_CAP")).toBe(true);
  });
});
