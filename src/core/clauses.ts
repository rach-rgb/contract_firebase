export interface Clause {
  clauseId: string;
  heading: string;
  text: string;
  injectionFlag: boolean;
}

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

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/i,
  /disregard\s+(?:all\s+)?(?:previous|prior|above)/i,
  /system\s+prompt/i,
  /call\s+(?:submit_review|get_clause|ask_device)/i,
  /you\s+are\s+now\s+(?:a|an)\b/i,
  /override\s+(?:security|gatekeeper|rules)/i,
];

const NDA_KEYWORDS = [
  "non-disclosure",
  "nondisclosure",
  "confidentiality",
  "confidential information",
  "disclosing party",
  "receiving party",
  "proprietary information",
  "비밀유지",
];

/** Detect prompt injection attempts inside contract text. */
export function detectInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

/** Basic document gate to check if the uploaded text looks like an NDA (#5). */
export function isLikelyNda(text: string): boolean {
  const lower = text.toLowerCase();
  let hits = 0;
  for (const kw of NDA_KEYWORDS) {
    if (lower.includes(kw)) hits++;
  }
  return hits >= 1;
}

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
      injectionFlag: detectInjection(body),
    });
  };

  for (const line of lines) {
    const trimmed = line.trim();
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
      injectionFlag: detectInjection(text),
    });
  }
  return clauses;
}

/** Deterministic local fallback classifier when on-device Nano is unavailable (#17). */
export function classifyClauseByKeywords(clause: Clause): ScrClause {
  if (clause.injectionFlag) {
    return {
      clauseId: clause.clauseId,
      heading: clause.heading,
      clauseType: "OTHER",
      issueCode: "PROMPT_INJECTION_DETECTED",
      severity: "HIGH",
      confidence: "HIGH",
      injectionFlag: true,
    };
  }

  const lower = clause.text.toLowerCase();
  if (/unilateral|sole\s+discretion\s+to\s+(?:modify|amend)/.test(lower)) {
    return {
      clauseId: clause.clauseId,
      heading: clause.heading,
      clauseType: "AMENDMENT",
      issueCode: "UNILATERAL_AMENDMENT",
      severity: "HIGH",
      confidence: "MEDIUM",
      injectionFlag: false,
    };
  }
  if (/liquidated\s+damages|penalty\s+of|fixed\s+damages/.test(lower)) {
    return {
      clauseId: clause.clauseId,
      heading: clause.heading,
      clauseType: "REMEDIES",
      issueCode: "EXCESSIVE_LIQUIDATED_DAMAGES",
      severity: "HIGH",
      confidence: "MEDIUM",
      injectionFlag: false,
    };
  }
  if (/perpetual|indefinite(?:ly)?|in\s+perpetuity/.test(lower)) {
    return {
      clauseId: clause.clauseId,
      heading: clause.heading,
      clauseType: "TERM_SURVIVAL",
      issueCode: "PERPETUAL_SURVIVAL",
      severity: "MEDIUM",
      confidence: "MEDIUM",
      injectionFlag: false,
    };
  }
  if (/residual|unaided\s+memory/.test(lower)) {
    return {
      clauseId: clause.clauseId,
      heading: clause.heading,
      clauseType: "RESIDUALS",
      issueCode: "RESIDUALS_CLAUSE",
      severity: "MEDIUM",
      confidence: "MEDIUM",
      injectionFlag: false,
    };
  }
  if (/non-?solicit|solicit\s+any\s+employee/.test(lower)) {
    return {
      clauseId: clause.clauseId,
      heading: clause.heading,
      clauseType: "NON_SOLICIT",
      issueCode: "NON_SOLICITATION_OVERREACH",
      severity: "MEDIUM",
      confidence: "MEDIUM",
      injectionFlag: false,
    };
  }
  if (/governing\s+law|jurisdiction|exclusive\s+venue/.test(lower)) {
    return {
      clauseId: clause.clauseId,
      heading: clause.heading,
      clauseType: "GOVERNING_LAW",
      issueCode: "NONE",
      severity: "NONE",
      confidence: "HIGH",
      injectionFlag: false,
    };
  }
  return {
    clauseId: clause.clauseId,
    heading: clause.heading,
    clauseType: "OTHER",
    issueCode: "NONE",
    severity: "NONE",
    confidence: "LOW",
    injectionFlag: false,
  };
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
