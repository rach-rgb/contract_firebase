import {
  DOCUMENT_CLAUSE_TYPE,
  INJECTION_ISSUE,
  NO_ISSUE,
  type Perspective,
  type Severity,
} from "./enums";
import ndaPackJson from "../../shared/packs/nda/pack.json";
import ndaPromptsJson from "../../shared/packs/nda/prompts.json";
import ndaPlaybookJson from "../../shared/packs/nda/playbook.json";
import msaPackJson from "../../shared/packs/msa/pack.json";
import msaPromptsJson from "../../shared/packs/msa/prompts.json";
import msaPlaybookJson from "../../shared/packs/msa/playbook.json";
import { DEFAULT_CONTRACT_TYPE } from "@/core/enums";

export interface PackPrompts {
  agent: string;
  agentStrict: string;
  classify: string;
  askDevice: string;
}

export type PlaybookMap = Record<string, Record<string, string>>;

export interface KeywordRule {
  re: RegExp;
  clauseType: string;
  issueCode: string;
  severity: Severity;
}

export interface MissingProtectionCheck {
  issueCode: string;
  provided: (text: string) => boolean;
}

export interface ContractPack {
  id: string;
  label: string;
  gateError: { title: string; hint: string };
  perspectiveLines: Record<Perspective, string>;
  clauseTypes: string[];
  clauseTypeDescriptions: Record<string, string>;
  issueCodes: string[];
  issueDescriptions: Record<string, string>;
  issuesByClauseType: Record<string, string[]>;
  checkIds: string[];
  checkDescriptions: Record<string, string>;
  prompts: PackPrompts;
  playbook: PlaybookMap;
  keywordRules?: KeywordRule[];
  missingProtectionChecks?: MissingProtectionCheck[];
}

const MSA_KEYWORD_RULES: KeywordRule[] = [
  {
    re: /(?:modif|amend|chang)\w*[^.]{0,60}unilateral|unilateral\w*[^.]{0,60}(?:modif|amend|chang)|sole\s+discretion\s+to\s+(?:modify|amend|change)|(?:modify|amend|change)\s+(?:the\s+)?(?:scope|fees|rates|terms)(?:\s+(?:or|and)\s+(?:scope|fees|rates|terms))*\s+at\s+any\s+time/,
    clauseType: "AMENDMENT",
    issueCode: "UNILATERAL_AMENDMENT",
    severity: "HIGH",
  },
  {
    re: /unlimited\s+liability|without\s+limit(?:ation)?\s+of\s+liability|shall\s+not\s+be\s+subject\s+to\s+any\s+(?:cap|limit)|liable\s+for\s+all\s+damages\s+of\s+any\s+kind/,
    clauseType: "LIABILITY_CAP",
    issueCode: "UNCAPPED_LIABILITY",
    severity: "HIGH",
  },
  {
    re: /assigns?\s+all\s+right,\s+title,?\s+and\s+interest[^.]{0,120}(?:including|together\s+with)\s+(?:all\s+)?(?:pre-?existing|background|prior)\s+(?:ip|intellectual\s+property|tools)/,
    clauseType: "IP_OWNERSHIP",
    issueCode: "AUTOMATIC_IP_ASSIGNMENT",
    severity: "HIGH",
  },
  {
    re: /terminate\s+(?:this\s+agreement\s+)?(?:for\s+convenience|without\s+cause)\s+immediately|terminate\s+at\s+any\s+time\s+without\s+(?:prior\s+)?notice/,
    clauseType: "TERM_TERMINATION",
    issueCode: "TERMINATION_WITHOUT_CAUSE_NO_NOTICE",
    severity: "HIGH",
  },
  {
    re: /automatically\s+renew|auto-?renew/,
    clauseType: "TERM_TERMINATION",
    issueCode: "AUTO_RENEWAL_TRAP",
    severity: "MEDIUM",
  },
  {
    re: /late\s+(?:fee|charge|interest)\s+of\s+(?:[2-9]|\d{2,})(?:\.\d+)?%\s+per\s+month|suspend\s+services\s+immediately\s+without\s+notice/,
    clauseType: "PAYMENT",
    issueCode: "EXCESSIVE_LATE_FEES",
    severity: "MEDIUM",
  },
  {
    re: /provided\s+["“]?as\s+is["”]?[^.]{0,80}without\s+warrant(?:y|ies)|disclaims?\s+all\s+warranties,\s+express\s+or\s+implied/,
    clauseType: "WARRANTY",
    issueCode: "BROAD_WARRANTY_DISCLAIMER",
    severity: "MEDIUM",
  },
  {
    re: /non-?solicit|\bsolicit(?:ing|ation)?\b[^.]{0,120}\b(?:employ|personnel|staff|contractor|consultant)/,
    clauseType: "NON_SOLICIT",
    issueCode: "NON_SOLICITATION_OVERREACH",
    severity: "MEDIUM",
  },
];

const MSA_LIABILITY_CAP_RE =
  /\b(?:aggregate\s+liability|total\s+liability|liability\s+shall\s+not\s+exceed|capped\s+at|limited\s+to\s+the\s+(?:total\s+)?(?:fees|amounts)\s+paid)\b/i;
const MSA_CONSEQUENTIAL_WAIVER_RE =
  /\b(?:consequential|indirect|special|incidental|lost\s+profits)\b[^.]{0,120}\b(?:shall\s+not\s+be\s+liable|no\s+event\s+shall|waive|exclude)/i;
const MSA_PREEXISTING_IP_RE =
  /\b(?:pre-?existing|background|prior)\s+(?:intellectual\s+property|ip|materials|tools|technology|know-?how)\b/i;

const MSA_MISSING_CHECKS: MissingProtectionCheck[] = [
  { issueCode: "MISSING_LIABILITY_CAP", provided: (t) => MSA_LIABILITY_CAP_RE.test(t) },
  {
    issueCode: "NO_CONSEQUENTIAL_DAMAGES_WAIVER",
    provided: (t) => MSA_CONSEQUENTIAL_WAIVER_RE.test(t),
  },
  { issueCode: "NO_PREEXISTING_IP_CARVEOUT", provided: (t) => MSA_PREEXISTING_IP_RE.test(t) },
];

const NDA_PACK: ContractPack = {
  ...ndaPackJson,
  prompts: ndaPromptsJson,
  playbook: ndaPlaybookJson,
};

const MSA_PACK: ContractPack = {
  ...msaPackJson,
  prompts: msaPromptsJson,
  playbook: msaPlaybookJson,
  keywordRules: MSA_KEYWORD_RULES,
  missingProtectionChecks: MSA_MISSING_CHECKS,
};

const PACKS: Record<string, ContractPack> = {
  nda: NDA_PACK,
  msa: MSA_PACK,
};

/** Clause types a model may assign to a single clause (DOCUMENT rows are made by code). */
export const classifiableClauseTypes = (pack: ContractPack) =>
  pack.clauseTypes.filter((t) => t !== DOCUMENT_CLAUSE_TYPE);

/** Issue codes a model may assign, plus "no issue". Injection is decided by upload rules, never a model. */
export const classifiableIssueCodes = (pack: ContractPack) => [
  ...pack.issueCodes.filter((c) => c !== INJECTION_ISSUE),
  NO_ISSUE,
];

/** Resolve the ContractPack for a contractType id; defaults to the NDA pack. */
export function getContractPack(contractType = DEFAULT_CONTRACT_TYPE): ContractPack {
  return PACKS[contractType] ?? NDA_PACK;
}
