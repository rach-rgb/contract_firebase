import { describe, expect, it } from "vitest";
import { assessNdaDocument } from "@/core/contractGate";
import { splitClauses } from "@/core/clauses";
import { SAMPLE_NDA } from "@/features/upload/sample";

describe("document gate", () => {
  it("checks NDA document gate correctly", () => {
    expect(
      assessNdaDocument("This Mutual Non-Disclosure Agreement is entered into...").status,
    ).not.toBe("block");
    expect(
      assessNdaDocument("Chocolate chip cookie recipe: 2 cups flour, 1 cup sugar.").status,
    ).toBe("block");
  });
});

describe("assessNdaDocument (3-tier NDA gate)", () => {
  it("passes the built-in SAMPLE_NDA", () => {
    const clauses = splitClauses(SAMPLE_NDA);
    expect(assessNdaDocument(SAMPLE_NDA, clauses.length).status).toBe("pass");
  });

  it("passes English NDAs and Korean NDA", () => {
    const enNda1 =
      "MUTUAL NON-DISCLOSURE AGREEMENT. Disclosing Party and Receiving Party agree to protect Confidential Information and return or destroy materials.";
    const enNda2 =
      "Between Disclosing Party and Receiving Party: Confidential Information excludes publicly available information.";
    const koNda =
      "비밀유지계약서. 정보제공자와 정보수령자는 비밀정보를 보호하며 계약 종료 시 반환 및 파기하여야 한다.";

    expect(assessNdaDocument(enNda1).status).toBe("pass");
    expect(assessNdaDocument(enNda2).status).toBe("pass");
    expect(assessNdaDocument(koNda).status).toBe("pass");
  });

  it("passes a typical NDA even when it mentions receipt, skills, or GDPR incidentally", () => {
    const typicalNda = `NON-DISCLOSURE AGREEMENT
Between Disclosing Party and Receiving Party.
1. Confidential Information includes technical know-how, skills, and experience.
2. Upon receipt of a written request, Receiving Party shall return or destroy all materials.
3. Both parties shall comply with the GDPR where applicable.`;

    const result = assessNdaDocument(typicalNda, splitClauses(typicalNda).length);
    expect(result.status).toBe("pass");
    expect(result.warnings).toHaveLength(0);
  });

  it("marks employment contract with confidentiality clause as ambiguous (and never blocks titled NDA)", () => {
    const employment =
      "Employment Agreement. Employee shall maintain Confidential Information and has extensive work experience.";
    const empResult = assessNdaDocument(employment);
    expect(empResult.status).toBe("ambiguous");
    expect(empResult.warnings).toContain("It contains resume/CV terms.");

    const titledWithPrivacy =
      "Non-Disclosure Agreement covering Confidential Information and our privacy policy.";
    expect(assessNdaDocument(titledWithPrivacy).status).not.toBe("block");
  });

  // Title and wording variants of real NDAs (ContractNLI) the gate used to block.
  it.each([
    ["en dash", "Non–Disclosure Agreement"],
    ["U+2010 hyphen", "Focus Group Non‐Disclosure Agreement"],
    ["spaced dash", "NON – DISCLOSURE AGREEMENT"],
    ["space", "Non Disclosure Agreement"],
    ["combined title", "NON-DISCLOSURE AND NON-CIRCUMVENT AGREEMENT"],
    ["slash title", "TRADE SECRET/NON-DISCLOSURE AGREEMENT"],
  ])("recognizes an NDA title with %s", (_, title) => {
    const nda = `${title}\nThe Discloser shares Confidential Information with the Recipient.`;
    expect(assessNdaDocument(nda).reasons).toContain("NDA title detected (+3)");
    expect(assessNdaDocument(nda).status).toBe("pass");
  });

  it("does not block an M&A confidentiality letter about Evaluation Materials", () => {
    const letter = `April 25, 1997
Dear Mr. Smith: In connection with your evaluation of a possible transaction, you agree as follows.
You will treat the Evaluation Materials as confidential and return or destroy them on request.`;
    expect(assessNdaDocument(letter).status).not.toBe("block");
  });

  it("does not pass another contract type that only has a confidentiality clause", () => {
    const distributor = `EXCLUSIVE DISTRIBUTOR AGREEMENT
1. Appointment. Supplier appoints Distributor for the Territory.
2. Confidentiality. Each Receiving Party shall protect Confidential Information of the Disclosing Party and return or destroy it on termination.
3. Term. This Agreement lasts three years.`;
    const result = assessNdaDocument(distributor, splitClauses(distributor).length);
    expect(result.status).toBe("ambiguous");
    expect(result.warnings.join(" ")).toMatch(/distributor agreement/i);
  });

  it("blocks privacy policy, resume, and receipt", () => {
    const privacyPolicy =
      "Privacy Policy. We use cookies and act as data controller under GDPR. Contact us for confidentiality.";
    const resume =
      "Curriculum Vitae. Education: B.S. Computer Science. Work Experience: Software Engineer. Skills: TypeScript.";
    const receipt = "Store Receipt. Item A $10.00. Subtotal: $10.00. VAT: $1.00. Total: $11.00.";

    expect(assessNdaDocument(privacyPolicy).status).toBe("block");
    expect(assessNdaDocument(resume).status).toBe("block");
    expect(assessNdaDocument(receipt).status).toBe("block");
  });
});
