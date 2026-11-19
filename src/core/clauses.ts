import {
  DOCUMENT_CLAUSE_TYPE,
  INJECTION_ISSUE,
  NO_ISSUE,
  NO_SEVERITY,
  UNKNOWN_CONFIDENCE,
  type Confidence,
  type ScrSeverity,
  DEFAULT_CONTRACT_TYPE,
} from "@/core/enums";
import { getContractPack } from "@/core/packs";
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
  severity: ScrSeverity;
  confidence: Confidence;
  injectionFlag: boolean;
}

const HEADING_RE =
  /^(?:(?:Article|Section|Clause)\s+\d+(?:\.\d+)*\.?|(?:\d+(?:\.\d+)*|[A-Z])\.)\s+\S+/i;
// More numbering styles seen in real NDAs: "2.1 The", "1) Proprietary", "(2) The", "1 - As",
// "II. PURPOSE", "ARTICLE IV". Case-sensitive: the next word must start with a capital, so a
// wrapped line such as "2.5 million shares" stays body text.
const NUMBERED_HEADING_RE =
  /^(?:\d+(?:\.\d+)+|\d{1,2}\)|\(\d{1,2}\)|\d{1,2}\s+[-–]|[IVX]{1,6}\.|(?:ARTICLE|Article|SECTION|Section)\s+[IVX]{1,6}\.?)\s+["“(]?[A-Z]/;
const isHeading = (line: string) => HEADING_RE.test(line) || NUMBERED_HEADING_RE.test(line);

/**
 * Longest clause text (UTF-8 bytes) kept in one piece. The Gatekeeper sends at most 4,096 bytes
 * per clause, and masking can make text a little longer.
 */
export const MAX_CLAUSE_BYTES = 3000;
// Where a long clause may be cut: at a line break, or after a sentence ending in a lowercase word
// of 3+ letters ("days." but not "St.", "Inc." or "U.S."). The cut goes after the match.
const CUT_RE = /\n|(?<=\b[a-z]{3,}[.;:]["”]?)[^\S\n]+(?=["“(]?[A-Z])/g;
const utf8 = new TextEncoder();
const byteLength = (s: string) => utf8.encode(s).length;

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

/** Score whether an uploaded document matches the selected contractType (NDA or MSA). */
export function assessContractDocument(
  text: string,
  clauseCount?: number,
  contractType = DEFAULT_CONTRACT_TYPE,
): NdaGateResult {
  if (contractType !== "msa") return assessNdaDocument(text, clauseCount);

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

/** clauseId of SCR rows about the whole document (a protection no clause provides). */
export const DOC_CLAUSE_ID = "DOC";

/** Number of distinct clauses in SCR rows (a clause can have several rows; DOC is not a clause). */
export const countClauses = (rows: readonly ScrClause[]): number =>
  new Set(rows.map((r) => r.clauseId).filter((id) => id !== DOC_CLAUSE_ID)).size;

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
    if (isHeading(trimmed)) {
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

/** Start/end of every occurrence of each string in `text`. */
function occurrences(text: string, strings: readonly string[]): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const s of strings) {
    for (let at = text.indexOf(s); at !== -1; at = text.indexOf(s, at + 1)) {
      ranges.push([at, at + s.length]);
    }
  }
  return ranges;
}

/** Cut `text` into pieces of at most `maxBytes` where possible, never inside a kept range. */
function cutText(text: string, keep: Array<[number, number]>, maxBytes: number): string[] {
  if (byteLength(text) <= maxBytes) return [text];
  const cuts = [...text.matchAll(CUT_RE)]
    .map((m) => m.index + m[0].length)
    .filter((c) => c < text.length && !keep.some(([s, e]) => s < c && c < e));
  const parts: string[] = [];
  let start = 0;
  let best = -1; // furthest cut so far that keeps text.slice(start, best) within maxBytes
  for (const c of [...cuts, text.length]) {
    if (byteLength(text.slice(start, c)) <= maxBytes) {
      best = c;
      continue;
    }
    if (best > start) {
      parts.push(text.slice(start, best));
      start = best;
    }
    if (byteLength(text.slice(start, c)) > maxBytes) {
      // No cut fits: this piece stays longer than maxBytes rather than splitting a sentence.
      parts.push(text.slice(start, c));
      start = c;
      best = -1;
    } else {
      best = c;
    }
  }
  if (start < text.length) parts.push(text.slice(start));
  return parts;
}

/**
 * Cut clauses longer than `maxBytes` into parts and renumber all clauses. A cut never falls inside
 * one of the `keepTogether` strings (the original values of the mask map), because applyMaskMap
 * masks each part on its own and a split value would leave its halves unmasked.
 */
export function splitLongClauses(
  clauses: readonly Clause[],
  keepTogether: Iterable<string> = [],
  maxBytes = MAX_CLAUSE_BYTES,
): Clause[] {
  const originals = [...keepTogether].filter((s) => s.trim().length > 0);
  const out: Clause[] = [];
  for (const clause of clauses) {
    const parts = cutText(clause.text, occurrences(clause.text, originals), maxBytes)
      .map((p) => p.trim())
      .filter(Boolean);
    parts.forEach((text, i) => {
      const whole = parts.length === 1;
      out.push({
        clauseId: `C${out.length + 1}`,
        heading: i === 0 ? clause.heading : `${clause.heading.slice(0, 68)} (part ${i + 1})`,
        text,
        injectionFlag: whole ? clause.injectionFlag : isInjected(text),
      });
    });
  }
  return out;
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
    // Tuned on ContractNLI train+dev ("shall not solicit some of Disclosing Party's
    // representatives"): soliciting, hiring or inducing the other side's staff.
    re: /non-?solicit|\bsolicit(?:ing|ation)?\b[^.]{0,120}\b(?:employ|personnel|staff|officer|director|representative|consultant|agent)|\b(?:hire|employ|engage)\b[^.]{0,60}\b(?:any|its)\s+(?:of\s+the\s+)?(?:employees?|officers?|personnel)|induce[^.]{0,80}(?:leave|terminate)[^.]{0,40}employ/,
    clauseType: "NON_SOLICIT",
    issueCode: "NON_SOLICITATION_OVERREACH",
    severity: "MEDIUM",
  },
  {
    // Information counts as confidential even when it was never marked (ContractNLI nda-1
    // "Contradiction": it need not be expressly identified). Tuned on train+dev only.
    re: /(?<!not\s+apply\s+to\s+information\s+)whether\s+or\s+not\s+(?:(?:it|such\s+\w+)\s+(?:is|was|are|were)\s+)?(?:so\s+|formally\s+|expressly\s+|specifically\s+)?(?:marked|designated|identified|labell?ed)|whether\s+(?:it\s+be|such\s+information\s+is)\s+(?:marked|designated|identified|labell?ed)[^.;]{0,40}\bor\s+not\b|\bis\s+or\s+is\s+not\s+(?:marked|designated|identified|labell?ed)|(?:regardless|irrespective|independently)\s+of\s+whether[^.;]{0,60}\b(?:marked|designated|identified|labell?ed)|(?:need\s+not|does\s+not\s+need\s+to|not\s+(?:be\s+)?required\s+to)\s+be\s+(?:identified\s+as\s+or\s+|so\s+|expressly\s+|specifically\s+)?(?:marked|designated|identified|labell?ed)|(?:although|even\s+(?:if|though))\s+not\s+(?:so\s+)?(?:marked|designated|identified|labell?ed)|without\s+an\s+appropriate\s+[^.;]{0,30}\b(?:stamp|legend)|absence\s+of\s+(?:any\s+)?(?:such\s+)?(?:a\s+)?(?:mark|marking|legend)\b[^.;]{0,40}\b(?:preclude|will\s+not|shall\s+not)|failure\s+(?:of\s+any\s+[^.;]{0,40}\s+to\s+be\s+marked|by\s+[^.;]{0,40}\s+to\s+include\s+any\s+legend)|unless\s+(?:it\s+is\s+)?specifically\s+(?:designated\s+as\s+non-?(?:proprietary|confidential)|stated\s+otherwise)|automatically\s+be\s+deemed\s+(?:to\s+be\s+)?(?:confidential|proprietary)|deemed\s+by\s+its\s+nature\s+to\s+be\s+confidential|obvious\s+from\s+its\s+content|assumed\s+to\s+be\s+of\s+a\s+confidential|(?:marked|designated)\s+as\s+(?:being\s+)?["“]?confidential["”]?\s+or\s+(?:which\s+)?(?:should|ought)\s+reasonably\s+(?:to\s+)?be\s+(?:considered|understood)|(?:given|based\s+on)\s+the\s+nature\s+of\s+(?:the|such)\s+information[^.;]{0,80}\b(?:should|ought\s+to|would)\b[^.;]{0,40}\bconfidential|reasonable\s+person\s+(?:in\s+the\s+same|familiar\s+with|receiving\s+such\s+information[^.;]{0,40}under\s+like|would\s+understand\s+to\s+be\s+confidential)|considered\s+as\s+confidential\s+by\s+a\s+party\s+exercising\s+reasonable\s+judgment/,
    clauseType: "DEFINITION",
    issueCode: "OVERBROAD_DEFINITION",
    severity: "MEDIUM",
  },
  {
    // An injunction without posting a bond or other security.
    re: /without\s+(?:the\s+)?(?:necessity|need|requirement)\s+(?:of|to|for)\s+(?:the\s+)?(?:post(?:ing)?|furnish(?:ing)?|provid(?:e|ing)|giv(?:e|ing)|secur(?:e|ing))[^.]{0,30}\bbond|without\s+(?:posting|furnishing|providing)\s+(?:a\s+|any\s+)?(?:bond|security)|waives?[^.]{0,80}\bbond\b|no\s+bond\s+(?:or\s+other\s+security\s+)?(?:shall|will)\s+be\s+required/,
    clauseType: "REMEDIES",
    issueCode: "INJUNCTIVE_RELIEF_NO_BOND",
    severity: "MEDIUM",
  },
];
const GOVERNING_LAW_RE = /governing\s+law|jurisdiction|exclusive\s+venue/;

/**
 * Deterministic local classifier, used when on-device Nano is unavailable (#17). Returns one SCR
 * row per finding (a clause can carry several issues), or one row with issue NONE.
 */
export function classifyClauseByKeywords(
  clause: Clause,
  contractType = DEFAULT_CONTRACT_TYPE,
): ScrClause[] {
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
        issueCode: INJECTION_ISSUE,
        severity: "HIGH",
        confidence: "HIGH",
      }),
    ];
  }

  const pack = getContractPack(contractType);
  const activeRules = pack.keywordRules ?? KEYWORD_RULES;
  const lower = clause.text.toLowerCase();
  const findings = activeRules
    .filter((r) => r.re.test(lower))
    .map((r) =>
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
      row({
        clauseType: "GOVERNING_LAW",
        issueCode: NO_ISSUE,
        severity: NO_SEVERITY,
        confidence: "HIGH",
      }),
    ];
  }
  return [
    row({
      clauseType: "OTHER",
      issueCode: NO_ISSUE,
      severity: NO_SEVERITY,
      confidence: UNKNOWN_CONFIDENCE,
    }),
  ];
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
