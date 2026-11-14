import { describe, expect, it } from "vitest";
import { formatMarkdownReport } from "@/features/analysis/report";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import type { Analysis } from "@/core/types";

describe("formatMarkdownReport", () => {
  const analysis: Analysis = {
    source: "cloud",
    summary: "Mutual NDA between [COMPANY_1] and [COMPANY_2].",
    risks: [
      {
        clauseRef: "Clause 4",
        severity: "HIGH",
        issue: "Unlimited liability for [COMPANY_2].",
        suggestion: "Cap liability at fees paid.",
      },
      {
        severity: "LOW",
        issue: "Minor notice period mismatch.",
      },
    ],
  };

  const receipt: PrivacyReceipt = {
    mode: "standard",
    totalBytesSent: 512,
    totalCanaryHits: 0,
    clausesSent: 1,
    totalClauses: 5,
    entries: [],
  };

  it("formats summary, risks, and privacy receipt with restored names", () => {
    const restore = (s: string) =>
      s.replace(/\[COMPANY_1\]/g, "Acme Corp").replace(/\[COMPANY_2\]/g, "Beta LLC");

    const md = formatMarkdownReport(analysis, receipt, "RECEIVING", restore);

    expect(md).toContain("# NDA Risk Analysis Report");
    expect(md).toContain("**Perspective**: RECEIVING");
    expect(md).toContain("Mutual NDA between Acme Corp and Beta LLC.");
    expect(md).toContain("### [HIGH] — Clause 4");
    expect(md).toContain("Unlimited liability for Beta LLC.");
    expect(md).toContain("**Playbook position:** Cap liability at fees paid.");
    expect(md).toContain("### [LOW]");
    expect(md).toContain("## Privacy Receipt");
    expect(md).toContain("**Total bytes sent to cloud**: 512");
    expect(md).toContain("**Clauses sent**: 1 / 5");
    expect(md).toContain("**Canary hits**: 0");
  });

  it("handles empty risks and null receipt", () => {
    const md = formatMarkdownReport(
      { source: "on-device", summary: "Clean NDA.", risks: [] },
      null,
      "MUTUAL",
    );
    expect(md).toContain("**Engine**: On-device only");
    expect(md).toContain("No significant risks identified.");
    expect(md).not.toContain("## Privacy Receipt");
  });

  it("includes cloud fallback reason in privacy receipt when present", () => {
    const md = formatMarkdownReport(
      { source: "on-device", summary: "Fallback.", risks: [], fallbackReason: "quota" },
      { ...receipt, fallbackReason: "quota" },
      "MUTUAL",
    );
    expect(md).toContain("**Cloud fallback reason**: Daily cloud quota reached");
  });
});
