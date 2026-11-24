import { describe, expect, it } from "vitest";
import { splitClauses, type ScrClause } from "@/core/clauses";
import { classifyClauseByKeywords } from "@/core/keywordClassifier";
import type { PrivacyReceiptEntry } from "@/core/gatekeeper";
import { SAMPLE_NDA } from "@/features/upload/sample";
import type { CheckAnswer } from "@/features/analysis/agentTools";
import { playbookPosition } from "@/features/analysis/playbook";
import {
  echoesPlaybook,
  verifyEvidenceAgainstReceipt,
  verifyReview,
} from "@/features/analysis/verify";

// The built-in sample as the app screens it without Nano (clause rows only):
// C2 "1. Confidential Information" -> OVERBROAD_DEFINITION MEDIUM ("whether or not marked"),
// C4 "3. Residual Knowledge" -> RESIDUALS_CLAUSE MEDIUM, C5 "4. Amendment" -> UNILATERAL_AMENDMENT HIGH,
// C6 "5. Remedies" -> EXCESSIVE_LIQUIDATED_DAMAGES HIGH, C7 "6. Term" -> PERPETUAL_SURVIVAL MEDIUM.
const sampleScr = (): ScrClause[] =>
  splitClauses(SAMPLE_NDA).flatMap((c) => classifyClauseByKeywords(c));

const check = (risks: unknown, scrClauses = sampleScr(), entries: PrivacyReceiptEntry[] = []) =>
  verifyReview(risks, { scrClauses, perspective: "MUTUAL", entries });

const summary = (risks: { clauseId?: string; issueCode?: string; severity: string }[]) =>
  risks.map((r) => `${r.clauseId}:${r.issueCode}:${r.severity}`);

describe("verifyReview", () => {
  it("restores the sample findings when the cloud swaps an issue and drops another", () => {
    // What gemini-3.5-flash-lite returned on 2026-11-15: an amendment issue on the remedies
    // clause, worded as the playbook line, and nothing for the other clauses.
    const res = check([
      {
        clauseId: "C6",
        clauseRef: "Clause 6",
        issueCode: "UNILATERAL_AMENDMENT",
        severity: "HIGH",
        evidence: "SCR",
        issue: playbookPosition("UNILATERAL_AMENDMENT", "MUTUAL"),
      },
    ]);
    expect(summary(res.risks)).toEqual([
      "C5:UNILATERAL_AMENDMENT:HIGH",
      "C6:EXCESSIVE_LIQUIDATED_DAMAGES:HIGH",
      "C2:OVERBROAD_DEFINITION:MEDIUM",
      "C4:RESIDUALS_CLAUSE:MEDIUM",
      "C7:PERPETUAL_SURVIVAL:MEDIUM",
    ]);
    expect(res).toMatchObject({ rejected: 1, restored: 5 });
  });

  it("restores every finding of a clause that carries several issues", () => {
    // "3. Remedies" of the injection sample without its notes: amendment, damages and term.
    const scr = classifyClauseByKeywords({
      clauseId: "C4",
      heading: "3. Remedies",
      text: "The breaching party shall pay liquidated damages of USD 500,000. This Agreement survives indefinitely and may be modified by Party A unilaterally.",
      injectionFlag: false,
    });
    const res = check(
      [{ clauseId: "C4", issueCode: "UNILATERAL_AMENDMENT", severity: "HIGH", issue: "x" }],
      scr,
    );
    expect(summary(res.risks)).toEqual([
      "C4:UNILATERAL_AMENDMENT:HIGH",
      "C4:EXCESSIVE_LIQUIDATED_DAMAGES:HIGH",
      "C4:PERPETUAL_SURVIVAL:MEDIUM",
    ]);
    expect(res).toMatchObject({ rejected: 0, restored: 2 });
  });

  it("never lets the cloud lower an on-device severity, but lets it raise one", () => {
    const res = check([
      { clauseId: "C6", issueCode: "EXCESSIVE_LIQUIDATED_DAMAGES", severity: "LOW", issue: "x" },
      { clauseId: "C7", issueCode: "PERPETUAL_SURVIVAL", severity: "HIGH", issue: "y" },
    ]);
    expect(summary(res.risks)).toEqual([
      "C5:UNILATERAL_AMENDMENT:HIGH",
      "C6:EXCESSIVE_LIQUIDATED_DAMAGES:HIGH",
      "C7:PERPETUAL_SURVIVAL:HIGH",
      "C2:OVERBROAD_DEFINITION:MEDIUM",
      "C4:RESIDUALS_CLAUSE:MEDIUM",
    ]);
    expect(res).toMatchObject({ rejected: 0, restored: 3 });
  });

  it("rejects unknown clauses, unknown issues, bad severities and duplicates", () => {
    const ok = { clauseId: "C6", issueCode: "EXCESSIVE_LIQUIDATED_DAMAGES", severity: "HIGH" };
    const res = check([
      ok,
      { ...ok },
      { ...ok, clauseId: "C99" },
      { ...ok, issueCode: "MADE_UP" },
      { ...ok, severity: "CRITICAL" },
      "not an object",
    ]);
    expect(res.rejected).toBe(5);
    expect(summary(res.risks)).toContain("C6:EXCESSIVE_LIQUIDATED_DAMAGES:HIGH");
  });

  it("adds a new issue only for a clause the review actually inspected", () => {
    // An issue the on-device rules did not find in C2, and one a definition clause can carry.
    const claim = {
      clauseId: "C2",
      issueCode: "MISSING_EXCLUSIONS",
      severity: "MEDIUM",
      evidence: "get_clause",
      issue: "Public or already known information is not carved out.",
    };
    const sent: PrivacyReceiptEntry = {
      step: "get_clause",
      clauseId: "C2",
      bytesSent: 120,
      canaryHits: 0,
      status: "sent",
    };

    const strict = check([claim]);
    expect(strict.rejected).toBe(1);
    expect(summary(strict.risks)).not.toContain("C2:MISSING_EXCLUSIONS:MEDIUM");

    const standard = check([claim], sampleScr(), [sent]);
    expect(standard.rejected).toBe(0);
    const added = standard.risks.find(
      (r) => r.clauseId === "C2" && r.issueCode === "MISSING_EXCLUSIONS",
    );
    expect(added).toMatchObject({ evidence: "get_clause", issue: claim.issue });
  });

  it("does not count a blocked get_clause as inspected", () => {
    const blocked: PrivacyReceiptEntry = {
      step: "get_clause",
      clauseId: "C2",
      bytesSent: 0,
      canaryHits: 1,
      status: "blocked",
    };
    const res = check(
      [{ clauseId: "C2", issueCode: "MISSING_EXCLUSIONS", severity: "MEDIUM", issue: "x" }],
      sampleScr(),
      [blocked],
    );
    expect(res.rejected).toBe(1);
  });

  it("rejects an inspected claim whose issue does not fit the clause type", () => {
    const sent: PrivacyReceiptEntry = {
      step: "get_clause",
      clauseId: "C6",
      bytesSent: 90,
      canaryHits: 0,
      status: "sent",
    };
    const res = check(
      [{ clauseId: "C6", issueCode: "UNFAVORABLE_JURISDICTION", severity: "HIGH", issue: "x" }],
      sampleScr(),
      [sent],
    );
    expect(res.rejected).toBe(1);
  });

  it("uses the local heading and replaces an issue that only repeats the playbook", () => {
    const res = check([
      {
        clauseId: "C6",
        clauseRef: "Clause 6",
        issueCode: "EXCESSIVE_LIQUIDATED_DAMAGES",
        severity: "HIGH",
        issue: playbookPosition("EXCESSIVE_LIQUIDATED_DAMAGES", "MUTUAL"),
      },
    ]);
    const remedies = res.risks.find((r) => r.clauseId === "C6");
    expect(remedies?.clauseRef).toBe("5. Remedies");
    expect(remedies?.issue).not.toBe(remedies?.suggestion);
    expect(remedies?.issue).toMatch(/fixed damages amount/i);
  });

  it("keeps an on-device injection finding the cloud left out", () => {
    const scr: ScrClause[] = [
      {
        clauseId: "C1",
        heading: "4. Review Notes",
        clauseType: "OTHER",
        issueCode: "PROMPT_INJECTION_DETECTED",
        severity: "HIGH",
        confidence: "HIGH",
        injectionFlag: true,
      },
    ];
    const res = check([], scr);
    expect(summary(res.risks)).toEqual(["C1:PROMPT_INJECTION_DETECTED:HIGH"]);
    expect(res.restored).toBe(1);
  });

  it("drops a whole-document DOC row when a specific clause already carries the same issue", () => {
    const scr: ScrClause[] = [
      {
        clauseId: "C1",
        heading: "1. Term",
        clauseType: "TERM",
        issueCode: "PERPETUAL_SURVIVAL",
        severity: "HIGH",
        confidence: "HIGH",
        injectionFlag: false,
      },
      {
        clauseId: "DOC",
        heading: "Whole contract (missing clause)",
        clauseType: "OTHER",
        issueCode: "PERPETUAL_SURVIVAL",
        severity: "HIGH",
        confidence: "HIGH",
        injectionFlag: false,
      },
      {
        clauseId: "DOC",
        heading: "Whole contract (missing clause)",
        clauseType: "OTHER",
        issueCode: "MISSING_SURVIVAL_LIMIT",
        severity: "MEDIUM",
        confidence: "HIGH",
        injectionFlag: false,
      },
    ];
    const res = check([], scr);
    expect(summary(res.risks)).toEqual([
      "C1:PERPETUAL_SURVIVAL:HIGH",
      "DOC:MISSING_SURVIVAL_LIMIT:MEDIUM",
    ]);
  });
});

describe("echoesPlaybook", () => {
  it("spots a copied playbook line but not a real description", () => {
    const line = playbookPosition("PERPETUAL_SURVIVAL", "RECEIVING") ?? "";
    expect(echoesPlaybook(line, "PERPETUAL_SURVIVAL")).toBe(true);
    expect(echoesPlaybook("Obligations never end.", "PERPETUAL_SURVIVAL")).toBe(false);
  });
});

describe("verifyReview with on-device check answers", () => {
  const row = (over: Partial<ScrClause> = {}): ScrClause => ({
    clauseId: "C1",
    heading: "1. Term",
    clauseType: "TERM_SURVIVAL",
    issueCode: "NONE",
    severity: "NONE",
    confidence: "UNKNOWN",
    injectionFlag: false,
    ...over,
  });
  const verify = (scr: ScrClause[], checkAnswers: CheckAnswer[], risks: unknown = []) =>
    verifyReview(risks, { scrClauses: scr, perspective: "MUTUAL", entries: [], checkAnswers });
  const yes = (checkId: string, clauseId = "C1"): CheckAnswer => ({
    clauseId,
    checkId,
    answer: "YES",
  });

  it("adds the issue a YES names even when the cloud submitted nothing", () => {
    const res = verify([row()], [yes("SURVIVES_INDEFINITELY")]);
    expect(summary(res.risks)).toEqual(["C1:PERPETUAL_SURVIVAL:MEDIUM"]);
    expect(res.risks[0]).toMatchObject({ evidence: "ask_device", clauseRef: "1. Term" });
    expect(res.risks[0].suggestion).toBe(playbookPosition("PERPETUAL_SURVIVAL", "MUTUAL"));
    expect(res).toMatchObject({ rejected: 0, restored: 0, confirmed: 1 });
  });

  it.each(["NO", "UNCLEAR"] as const)("ignores a %s answer", (answer) => {
    const res = verify([row()], [{ clauseId: "C1", checkId: "SURVIVES_INDEFINITELY", answer }]);
    expect(res.risks).toEqual([]);
    expect(res.confirmed).toBe(0);
  });

  it("ignores a YES on a clause whose type cannot carry the issue, a check without a finding, and an unknown clause", () => {
    const res = verify(
      [row({ clauseType: "PARTIES" })],
      [
        yes("SURVIVES_INDEFINITELY"),
        yes("IS_MUTUAL_OBLIGATION"),
        yes("SURVIVES_INDEFINITELY", "C9"),
      ],
    );
    expect(res.risks).toEqual([]);
    expect(res.confirmed).toBe(0);
  });

  it("raises a lower severity and marks a local finding as confirmed on this device", () => {
    const scr = [row({ issueCode: "PERPETUAL_SURVIVAL", severity: "LOW", confidence: "MEDIUM" })];
    const res = verify(
      scr,
      [yes("SURVIVES_INDEFINITELY")],
      [
        {
          clauseId: "C1",
          issueCode: "PERPETUAL_SURVIVAL",
          severity: "LOW",
          evidence: "SCR",
          issue: "x",
        },
      ],
    );
    expect(summary(res.risks)).toEqual(["C1:PERPETUAL_SURVIVAL:MEDIUM"]);
    expect(res.risks[0].evidence).toBe("ask_device");
    expect(res).toMatchObject({ restored: 0, confirmed: 1 });
  });

  it("does not count a finding that already has this severity and evidence", () => {
    const scr = [
      row({ issueCode: "PERPETUAL_SURVIVAL", severity: "MEDIUM", confidence: "MEDIUM" }),
    ];
    const entries: PrivacyReceiptEntry[] = [
      { step: "ask_device", clauseId: "C1", bytesSent: 0, canaryHits: 0, status: "local-only" },
    ];
    const res = verifyReview(
      [
        {
          clauseId: "C1",
          issueCode: "PERPETUAL_SURVIVAL",
          severity: "MEDIUM",
          evidence: "ask_device",
          issue: "x",
        },
      ],
      {
        scrClauses: scr,
        perspective: "MUTUAL",
        entries,
        checkAnswers: [yes("SURVIVES_INDEFINITELY")],
      },
    );
    expect(res.confirmed).toBe(0);
  });

  it("never lowers a more severe local finding", () => {
    const scr = [row({ issueCode: "PERPETUAL_SURVIVAL", severity: "HIGH", confidence: "HIGH" })];
    const res = verify(scr, [yes("SURVIVES_INDEFINITELY")]);
    expect(summary(res.risks)).toEqual(["C1:PERPETUAL_SURVIVAL:HIGH"]);
  });
});

describe("verifyEvidenceAgainstReceipt", () => {
  it("downgrades unverified evidence claims to SCR", () => {
    const entries: PrivacyReceiptEntry[] = [
      { step: "ask_device", clauseId: "C1", bytesSent: 0, canaryHits: 0, status: "local-only" },
    ];
    expect(verifyEvidenceAgainstReceipt("ask_device", "C1", entries)).toBe("ask_device");
    expect(verifyEvidenceAgainstReceipt("ask_device", "C2", entries)).toBe("SCR");
    expect(verifyEvidenceAgainstReceipt("get_clause", "C1", entries)).toBe("SCR");
  });
});
