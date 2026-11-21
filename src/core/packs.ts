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
import { MSA_KEYWORD_RULES, NDA_KEYWORD_RULES } from "@/core/keywordRules";

export interface PackPrompts {
  /** Tool loop that may read masked clause text (Standard). */
  agent: string;
  /** One JSON answer from the SCR alone, no tools (Strict). */
  agentStrict: string;
  /** Tool loop that can only ask the device yes/no questions (Strict); never sees clause text. */
  agentStrictAskDevice: string;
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
  /** A YES to the check means the clause has this issue; the device answer alone decides it. */
  checkFindings: Record<string, { issueCode: string; severity: string }>;
  prompts: PackPrompts;
  playbook: PlaybookMap;
  keywordRules: KeywordRule[];
  missingProtectionChecks?: MissingProtectionCheck[];
}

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
  keywordRules: NDA_KEYWORD_RULES,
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
