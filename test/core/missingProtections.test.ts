import { describe, expect, it } from "vitest";
import { countClauses, DOC_CLAUSE_ID, splitClauses } from "@/core/clauses";
import {
  buildKeywordScr,
  findMissingProtections,
  missingProtections,
} from "@/core/missingProtections";
import { verifyReview } from "@/features/analysis/verify";
import { SAMPLE_NDA } from "@/features/upload/sample";

const PROTECTED = `1. Exclusions
Confidential Information does not include information that is in the public domain or is independently developed.
2. Compelled disclosure
If the Recipient is required by law to disclose Confidential Information, it shall first notify the Discloser.
3. Return
On termination the Recipient shall return or destroy all Confidential Information.`;

describe("missingProtections", () => {
  it("finds nothing missing in a contract that has all three protections", () => {
    expect(missingProtections(PROTECTED)).toEqual([]);
  });

  it.each([
    ["NO_RETURN_OR_DESTRUCTION", PROTECTED.replace(/3\. Return[\s\S]*/, "")],
    ["MISSING_EXCLUSIONS", PROTECTED.replace(/1\. Exclusions\n.*\n/, "")],
    [
      "COMPELLED_DISCLOSURE_NO_NOTICE",
      PROTECTED.replace(/, it shall first notify the Discloser/, ""),
    ],
  ])("reports %s when only that protection is absent", (issueCode, text) => {
    expect(missingProtections(text)).toEqual([issueCode]);
  });

  it("does not count a notice clause far from the legal demand", () => {
    const text = `${PROTECTED.replace(/, it shall first notify the Discloser/, "")}\n${"Other terms apply. ".repeat(60)}\nNotices must be in writing.`;
    expect(missingProtections(text)).toContain("COMPELLED_DISCLOSURE_NO_NOTICE");
  });

  it("recognizes other common wording of the same protections", () => {
    const text = `Evaluation Material does not include information that becomes available to you on a non-confidential basis from a source other than the Company.
If you are requested or required (by oral questions, subpoena or similar process) to disclose any Evaluation Material, you shall provide prompt written notice.
Upon request you will destroy all copies.`;
    expect(missingProtections(text)).toEqual([]);
  });

  it("skips the checks for a contract that is not mostly in English", () => {
    const ko =
      "비밀유지계약서\n1. 비밀정보\n수령자는 비밀정보를 보호한다.\n2. 기간\n계약은 2년간 유효하다.";
    expect(missingProtections(ko)).toEqual([]);
  });

  it("finds all three gaps in the built-in sample, which has none of them", () => {
    expect(missingProtections(SAMPLE_NDA)).toEqual([
      "NO_RETURN_OR_DESTRUCTION",
      "MISSING_EXCLUSIONS",
      "COMPELLED_DISCLOSURE_NO_NOTICE",
    ]);
  });
});

describe("buildKeywordScr", () => {
  it("adds whole-document rows after the clause rows, and they are not counted as clauses", () => {
    const clauses = splitClauses(SAMPLE_NDA);
    const rows = buildKeywordScr(clauses);
    const doc = rows.filter((r) => r.clauseId === DOC_CLAUSE_ID);
    expect(doc).toHaveLength(3);
    expect(rows.slice(-3)).toEqual(doc);
    expect(doc[0]).toMatchObject({ clauseType: "DOCUMENT", heading: "Whole document" });
    expect(countClauses(rows)).toBe(clauses.length);
  });
});

describe("whole-document rows in the verifier", () => {
  const scr = findMissingProtections("1. Term\nTwo years.");

  it("restores them when the cloud leaves them out", () => {
    const res = verifyReview([], { scrClauses: scr, perspective: "MUTUAL", entries: [] });
    expect(res.risks.map((r) => r.issueCode)).toEqual([
      "NO_RETURN_OR_DESTRUCTION",
      "MISSING_EXCLUSIONS",
      "COMPELLED_DISCLOSURE_NO_NOTICE",
    ]);
    expect(res.risks[0].clauseRef).toBe("Whole document");
  });

  it("rejects a document-level issue the code did not find", () => {
    const protectedScr = findMissingProtections(PROTECTED.replace(/3\. Return[\s\S]*/, ""));
    const res = verifyReview(
      [
        {
          clauseId: DOC_CLAUSE_ID,
          issueCode: "MISSING_EXCLUSIONS",
          severity: "MEDIUM",
          issue: "x",
        },
      ],
      { scrClauses: protectedScr, perspective: "MUTUAL", entries: [] },
    );
    expect(res.rejected).toBe(1);
    expect(res.risks.map((r) => r.issueCode)).toEqual(["NO_RETURN_OR_DESTRUCTION"]);
  });
});
