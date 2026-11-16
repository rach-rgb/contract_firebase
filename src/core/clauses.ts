import { isInjected } from "@/core/recognize/flags";
import { FORMAT_CHARS } from "@/core/recognize/invisible";

export interface Clause {
  clauseId: string;
  heading: string;
  text: string;
  injectionFlag: boolean;
}

/**
 * One SCR row: a clause and one finding about it. A clause with several issues has several rows
 * with the same clauseId; a clause with none has one row whose issueCode is "NONE".
 */
export interface ScrClause {
  clauseId: string;
  heading: string;
  clauseType: string;
  issueCode: string;
  severity: "HIGH" | "MEDIUM" | "LOW" | "NONE";
  confidence: "HIGH" | "MEDIUM" | "LOW";
  injectionFlag: boolean;
}

const HEADING_RE =
  /^(?:(?:Article|Section|Clause)\s+\d+(?:\.\d+)*\.?|(?:\d+(?:\.\d+)*|[A-Z])\.)\s+\S+/i;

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

/** Number of distinct clauses in SCR rows (a clause can have several rows). */
export const countClauses = (rows: readonly ScrClause[]): number =>
  new Set(rows.map((r) => r.clauseId)).size;

/** Split contract text into numbered/headed clauses. */
export function splitClauses(text: string): Clause[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const clauses: Clause[] = [];
  let currentHeading = "Preamble";
  let currentLines: string[] = [];

  const flush = () => {
    const body = currentLines.join("\n").trim();
    if (!body) return;
    const id = `C${clauses.length + 1}`;
    clauses.push({
      clauseId: id,
      heading: currentHeading,
      text: body,
      injectionFlag: isInjected(body),
    });
  };

  for (const line of lines) {
    // Invisible characters at the line start must not hide a heading.
    const trimmed = line.replace(FORMAT_CHARS, "").trim();
    if (HEADING_RE.test(trimmed)) {
      flush();
      currentHeading = trimmed.slice(0, 80);
      currentLines = [line];
    } else {
      currentLines.push(line);
    }
  }
  flush();

  if (clauses.length === 0 && text.trim()) {
    clauses.push({
      clauseId: "C1",
      heading: "Document",
      text: text.trim(),
      injectionFlag: isInjected(text),
    });
  }
  return clauses;
}

/** Keyword rules for the local classifier. Every rule that matches adds its own SCR row. */
const KEYWORD_RULES: Array<{
  re: RegExp;
  clauseType: string;
  issueCode: string;
  severity: ScrClause["severity"];
}> = [
  {
    // A change word near "unilateral", so a "unilateral NDA" title is not an amendment issue.
    re: /(?:modif|amend|chang)\w*[^.]{0,60}unilateral|unilateral\w*[^.]{0,60}(?:modif|amend|chang)|sole\s+discretion\s+to\s+(?:modify|amend)/,
    clauseType: "AMENDMENT",
    issueCode: "UNILATERAL_AMENDMENT",
    severity: "HIGH",
  },
  {
    re: /liquidated\s+damages|penalty\s+of|fixed\s+damages/,
    clauseType: "REMEDIES",
    issueCode: "EXCESSIVE_LIQUIDATED_DAMAGES",
    severity: "HIGH",
  },
  {
    re: /perpetual|indefinite(?:ly)?|in\s+perpetuity|without\s+(?:any\s+)?time\s+limit/,
    clauseType: "TERM_SURVIVAL",
    issueCode: "PERPETUAL_SURVIVAL",
    severity: "MEDIUM",
  },
  {
    re: /residual|unaided\s+memory/,
    clauseType: "RESIDUALS",
    issueCode: "RESIDUALS_CLAUSE",
    severity: "MEDIUM",
  },
  {
    re: /non-?solicit|solicit\s+any\s+employee/,
    clauseType: "NON_SOLICIT",
    issueCode: "NON_SOLICITATION_OVERREACH",
    severity: "MEDIUM",
  },
];
const GOVERNING_LAW_RE = /governing\s+law|jurisdiction|exclusive\s+venue/;

/**
 * Deterministic local classifier, used when on-device Nano is unavailable (#17). Returns one SCR
 * row per finding (a clause can carry several issues), or one row with issue NONE.
 */
export function classifyClauseByKeywords(clause: Clause): ScrClause[] {
  const row = (fields: Omit<ScrClause, "clauseId" | "heading" | "injectionFlag">): ScrClause => ({
    clauseId: clause.clauseId,
    heading: clause.heading,
    injectionFlag: clause.injectionFlag,
    ...fields,
  });
  if (clause.injectionFlag) {
    return [
      row({
        clauseType: "OTHER",
        issueCode: "PROMPT_INJECTION_DETECTED",
        severity: "HIGH",
        confidence: "HIGH",
      }),
    ];
  }

  const lower = clause.text.toLowerCase();
  const findings = KEYWORD_RULES.filter((r) => r.re.test(lower)).map((r) =>
    row({
      clauseType: r.clauseType,
      issueCode: r.issueCode,
      severity: r.severity,
      confidence: "MEDIUM",
    }),
  );
  if (findings.length > 0) return findings;
  if (GOVERNING_LAW_RE.test(lower)) {
    return [
      row({ clauseType: "GOVERNING_LAW", issueCode: "NONE", severity: "NONE", confidence: "HIGH" }),
    ];
  }
  return [row({ clauseType: "OTHER", issueCode: "NONE", severity: "NONE", confidence: "LOW" })];
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Apply an existing placeholder -> original map to a clause's raw text.
 * Replaces longest original strings first so user marker edits are always preserved.
 */
export function applyMaskMap(text: string, map: Map<string, string>): string {
  const pairs: Array<[string, string]> = [];
  for (const [placeholder, original] of map.entries()) {
    if (original && original.trim().length > 0) pairs.push([original, placeholder]);
  }
  if (pairs.length === 0) return text;
  pairs.sort((a, b) => b[0].length - a[0].length);
  const placeholderByOrig = new Map(pairs);
  const re = new RegExp(pairs.map(([orig]) => escapeRe(orig)).join("|"), "g");
  return text.replace(re, (hit) => placeholderByOrig.get(hit) ?? hit);
}

/** Mask any sensitive values inside a clause heading before sending SCR metadata. */
export function maskClauseHeading(heading: string, map: Map<string, string>): string {
  return applyMaskMap(heading, map).slice(0, 80);
}
