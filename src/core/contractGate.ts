import { DEFAULT_CONTRACT_TYPE } from "@/core/enums";

export type NdaGateStatus = "pass" | "ambiguous" | "block";

export interface NdaGateResult {
  status: NdaGateStatus;
  score: number;
  reasons: string[];
  warnings: string[];
}

// "Non-Disclosure", "Non–Disclosure" (en dash), "Non‐Disclosure" (U+2010), "NON – DISCLOSURE".
const NON_DISCLOSURE = String.raw`non\s*[-‐-―]?\s*disclosure`;
// The exact title anywhere in the text.
const NDA_TITLE_RE = new RegExp(
  String.raw`\b(?:${NON_DISCLOSURE}|confidentiality|secrecy)\s+(?:agreement|undertaking)\b|비밀유지\s*(?:계약|약정)`,
  "i",
);
// A combined title such as "NON-DISCLOSURE AND NON-CIRCUMVENT AGREEMENT", only where a title sits.
const NDA_COMBINED_TITLE_RE = new RegExp(
  String.raw`\b(?:${NON_DISCLOSURE}|confidentiality|confidential\s+information\s+disclosure)\b[^.\n]{0,60}?\b(?:agreement|undertaking)\b`,
  "i",
);
const TITLE_ZONE_CHARS = 400;
// Another contract type named where the title sits ("DISTRIBUTOR AGREEMENT"). Such a contract
// often has a confidentiality clause, so it scores like an NDA.
const OTHER_CONTRACT_TITLE_RE =
  /\b(?:agency|affiliate|co-?branding|collaboration|consulting|cooperation|development|distribut(?:ion|or)|employment|endorsement|franchise|hosting|joint\s+venture|lease|licen[cs]e|loan|maintenance|manufacturing|marketing|outsourcing|promotion|purchase|reseller|services?|sponsorship|strategic\s+alliance|supply|transportation)\s+agreement\b/i;
const PARTIES_RE =
  /\b(?:disclosing|receiving)\s+part(?:y|ies)\b|\bdiscloser\b|정보\s*(?:제공자|수령자)|수령\s*당사자/i;
// M&A confidentiality letters say "Evaluation Material" instead of "Confidential Information".
const CONF_INFO_RE =
  /\b(?:confidential|proprietary)\s+information\b|\bevaluation\s+materials?\b|비밀\s*정보/i;
const EXCLUSIONS_RE =
  /\b(?:publicly\s+available|public\s+domain|prior\s+possession|independently\s+developed)\b|공지된\s*정보|이미\s*보유/i;
const RETURN_DESTROY_RE =
  /\breturn\b[^.]{0,80}\bdestr(?:oy|uction)\b|\bdestr(?:oy|uction)\b[^.]{0,80}\breturn\b|반환\s*(?:또는|및)\s*파기|파기하여야/i;

const NEGATIVE_SIGNALS: Array<{ re: RegExp; reason: string }> = [
  {
    re: /\b(?:curriculum\s+vitae|work\s+experience)\b|(?:^|\n)\s*education\s*:|학력|경력\s*사항/i,
    reason: "It contains resume/CV terms.",
  },
  {
    re: /\b(?:subtotal|invoice\s+number|amount\s+due)\b|부가가치세|영수증|청구서/i,
    reason: "It contains invoice/receipt terms.",
  },
  {
    re: /\b(?:privacy\s+policy|cookie\s+policy)\b|개인정보\s*처리방침/i,
    reason: "It contains privacy-policy terms.",
  },
];

/** Score whether an uploaded document looks like an NDA (3-tier: pass / ambiguous / block). */
export function assessNdaDocument(text: string, clauseCount?: number): NdaGateResult {
  let score = 0;
  const reasons: string[] = [];
  const warnings: string[] = [];
  const hasTitle =
    NDA_TITLE_RE.test(text) || NDA_COMBINED_TITLE_RE.test(text.slice(0, TITLE_ZONE_CHARS));

  if (hasTitle) {
    score += 3;
    reasons.push("NDA title detected (+3)");
  }
  if (PARTIES_RE.test(text)) {
    score += 2;
    reasons.push("Disclosing/Receiving party terms (+2)");
  }
  if (CONF_INFO_RE.test(text)) {
    score += 2;
    reasons.push("Confidential Information terms (+2)");
  }
  if (EXCLUSIONS_RE.test(text)) {
    score += 1;
    reasons.push("Standard NDA exclusions (+1)");
  }
  if (RETURN_DESTROY_RE.test(text)) {
    score += 1;
    reasons.push("Return/destroy obligation (+1)");
  }
  if ((clauseCount ?? 0) >= 3) {
    score += 1;
    reasons.push("Multiple structured clauses (+1)");
  }

  let penalty = 0;
  for (const sig of NEGATIVE_SIGNALS) {
    if (sig.re.test(text)) {
      penalty++;
      reasons.push(sig.reason);
      warnings.push(sig.reason);
    }
  }

  // Negative signals can demote pass -> ambiguous, never block a titled NDA.
  // High-confidence NDAs (score >= 6) stay "pass" even if a negative term appears incidentally.
  let status: NdaGateStatus;
  if (score >= 6 || (score >= 4 && penalty === 0)) {
    status = "pass";
  } else if (hasTitle || score >= 2) {
    status = "ambiguous";
  } else {
    status = "block";
  }

  const otherTitle = hasTitle
    ? null
    : OTHER_CONTRACT_TITLE_RE.exec(text.slice(0, TITLE_ZONE_CHARS));
  if (otherTitle && status === "pass") {
    const reason = `Its title names another contract type (“${otherTitle[0]}”).`;
    reasons.push(reason);
    warnings.push(reason);
    status = "ambiguous";
  }

  return { status, score, reasons, warnings };
}

const MSA_TITLE_RE =
  /\b(?:master\s+services?\s+agreement|services?\s+agreement|consulting\s+agreement|statement\s+of\s+work|professional\s+services\s+agreement)\b|용역\s*계약|서비스\s*계약/i;
const MSA_PARTIES_RE =
  /\b(?:service\s+provider|provider|vendor|consultant|contractor|client|customer)\b/i;
const MSA_SCOPE_RE = /\b(?:statement\s+of\s+work|deliverables?|services|milestones?|acceptance)\b/i;
const MSA_COMMERCIAL_RE =
  /\b(?:invoices?|fees|payment\s+terms|limitation\s+of\s+liability|indemnif)\b/i;

function assessMsaDocument(text: string, clauseCount?: number): NdaGateResult {
  let score = 0;
  const reasons: string[] = [];
  const warnings: string[] = [];
  const hasTitle = MSA_TITLE_RE.test(text);
  if (hasTitle) {
    score += 3;
    reasons.push("Service agreement / MSA title detected (+3)");
  }
  if (MSA_PARTIES_RE.test(text)) {
    score += 2;
    reasons.push("Provider/Customer party terms (+2)");
  }
  if (MSA_SCOPE_RE.test(text)) {
    score += 2;
    reasons.push("Scope/deliverables terms (+2)");
  }
  if (MSA_COMMERCIAL_RE.test(text)) {
    score += 1;
    reasons.push("Commercial payment/liability terms (+1)");
  }
  if ((clauseCount ?? 0) >= 3) {
    score += 1;
    reasons.push("Multiple structured clauses (+1)");
  }

  let penalty = 0;
  for (const sig of NEGATIVE_SIGNALS) {
    if (sig.re.test(text)) {
      penalty++;
      reasons.push(sig.reason);
      warnings.push(sig.reason);
    }
  }

  let status: NdaGateStatus;
  if (score >= 6 || (score >= 4 && penalty === 0)) {
    status = "pass";
  } else if (hasTitle || score >= 2) {
    status = "ambiguous";
  } else {
    status = "block";
  }
  return { status, score, reasons, warnings };
}

const GATES: Record<string, (text: string, clauseCount?: number) => NdaGateResult> = {
  nda: assessNdaDocument,
  msa: assessMsaDocument,
};

/** Score whether an uploaded document matches the selected contractType. */
export function assessContractDocument(
  text: string,
  clauseCount?: number,
  contractType = DEFAULT_CONTRACT_TYPE,
): NdaGateResult {
  return (GATES[contractType] ?? assessNdaDocument)(text, clauseCount);
}
