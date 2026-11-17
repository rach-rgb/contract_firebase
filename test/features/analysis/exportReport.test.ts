import { describe, expect, it } from "vitest";
import {
  buildReport,
  buildReportsZip,
  fileStem,
  reportFileName,
} from "@/features/analysis/exportReport";
import type { Report } from "@/features/analysis/exportReport";

const report = (title = "[PARTY_1] NDA"): Report => ({
  title,
  contractType: "NDA",
  date: "2026-11-12",
  source: "cloud",
  summary: "Mutual NDA with a broad definition.",
  findings: [
    { severity: "LOW", issue: "Minor term." },
    { severity: "HIGH", clauseRef: "§4", issue: "Unlimited liability.", suggestion: "Add a cap." },
  ],
});

describe("buildReport", () => {
  it("matches the expected Markdown", () => {
    expect(buildReport(report())).toMatchInlineSnapshot(`
      "# [PARTY_1] NDA

      - Contract type: NDA
      - Date: 2026-11-12
      - Analyzed by: Gemini

      ## Summary

      Mutual NDA with a broad definition.

      ## Findings (2)

      ### 1. [High] §4

      Unlimited liability.

      **Suggested change:** Add a cap.

      ### 2. [Low] General

      Minor term.

      ---

      _Not legal advice. This is an automated review; have a lawyer check the contract._
      "
    `);
  });

  it("says so when nothing was found", () => {
    expect(buildReport({ ...report(), findings: [] })).toContain("No risks found.");
  });
});

describe("file names", () => {
  it("strips unsafe characters", () => {
    expect(fileStem("[PARTY_1] / NDA: v2")).toBe("PARTY_1_NDA_v2");
    expect(fileStem("///")).toBe("report");
    expect(reportFileName(report())).toBe("2026-11-12_PARTY_1_NDA.md");
  });
});

describe("buildReportsZip", () => {
  const names = (zip: Uint8Array) => {
    const text = new TextDecoder().decode(zip);
    return [...text.matchAll(/\d{4}-\d{2}-\d{2}_[A-Za-z0-9_.-]+\.md/g)].map((m) => m[0]);
  };

  it("holds one separate file per report, with unique names", () => {
    const zip = buildReportsZip([report(), report(), report("Other")]);
    expect(zip[0]).toBe(0x50); // "PK"
    const end = new DataView(zip.buffer, zip.length - 22);
    expect(end.getUint32(0, true)).toBe(0x06054b50);
    expect(end.getUint16(10, true)).toBe(3);
    const found = new Set(names(zip));
    expect(found).toEqual(
      new Set(["2026-11-12_PARTY_1_NDA.md", "2026-11-12_PARTY_1_NDA_2.md", "2026-11-12_Other.md"]),
    );
  });
});

describe("buildReport clauses", () => {
  it("lists every reviewed clause, including those with no issue", () => {
    const md = buildReport({
      ...report(),
      clauses: [
        {
          heading: "1. Term",
          topic: "Term survival",
          finding: "Perpetual survival",
          risk: "Medium",
        },
        { heading: "2. Law", topic: "Governing law", finding: "No issue", risk: "None" },
      ],
    });
    expect(md).toContain("## Clauses reviewed (2)");
    expect(md).toContain("| 1 | 1. Term | Term survival | Perpetual survival | Medium |");
    expect(md).toContain("| 2 | 2. Law | Governing law | No issue | None |");
  });

  it("groups multiple findings under the same clause and numbers by clause", () => {
    const md = buildReport({
      ...report(),
      clauseGroups: [
        {
          heading: "1. Definition",
          rows: [
            { topic: "Confidentiality", finding: "Overbroad definition", risk: "Medium" },
            { topic: "Confidentiality", finding: "No return or destruction", risk: "High" },
          ],
        },
        {
          heading: "2. Law",
          rows: [{ topic: "Governing law", finding: "No issue", risk: "None" }],
        },
      ],
    });
    expect(md).toContain("## Clauses reviewed (2)");
    expect(md).toContain("| 1 | 1. Definition | Confidentiality | Overbroad definition | Medium |");
    expect(md).toContain("|  |  | Confidentiality | No return or destruction | High |");
    expect(md).toContain("| 2 | 2. Law | Governing law | No issue | None |");
  });

  it("groups legacy flat clauses with the same heading in insertion order", () => {
    const md = buildReport({
      ...report(),
      clauses: [
        { heading: "2", topic: "Confidentiality", finding: "Overbroad", risk: "Medium" },
        { heading: "1", topic: "Term", finding: "Perpetual", risk: "High" },
        { heading: "2", topic: "Confidentiality", finding: "No return", risk: "Low" },
      ],
    });
    expect(md).toContain("## Clauses reviewed (2)");
    expect(md).toContain("| 1 | 2 | Confidentiality | Overbroad | Medium |");
    expect(md).toContain("|  |  | Confidentiality | No return | Low |");
    expect(md).toContain("| 2 | 1 | Term | Perpetual | High |");
  });

  it("shows Gemini Nano in Analyzed by when inferenceSource is on_device", () => {
    const md = buildReport({
      ...report(),
      inferenceSource: "on_device",
    });
    expect(md).toContain("- Analyzed by: Gemini Nano (on-device)");
  });
});
