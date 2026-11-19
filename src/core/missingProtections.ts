import { DOC_CLAUSE_ID, type Clause, type ScrClause } from "./clauses";
import { classifyClauseByKeywords } from "./keywordClassifier";
import { DOCUMENT_CLAUSE_TYPE } from "./enums";
import { getContractPack } from "./packs";
import { DEFAULT_CONTRACT_TYPE } from "@/core/enums";

// Each check looks for wording that PROVIDES the protection anywhere in the contract. A contract
// with none of it gets a "missing" finding. Tuned on ContractNLI train+dev so that a "missing"
// claim is rarely wrong (precision first); results on its test split are in docs/evaluate.md.

/** A duty to return or destroy the information (ContractNLI nda-16). */
const RETURN_OR_DESTROY_RE = /\b(?:return|returned|destroy|destroyed|destruction)\b/i;

/** Standard exclusions: public, already known, independently developed, from a third party
 * (ContractNLI nda-12, nda-13). */
const EXCLUSIONS_RE = new RegExp(
  [
    String.raw`public\s+domain`,
    String.raw`publicly\s+(?:available|known)`,
    String.raw`generally\s+(?:available|known)\s+to\s+the\s+public`,
    String.raw`becomes?\s+(?:publicly\s+)?(?:public|available\s+to\s+the\s+public)`,
    String.raw`been\s+public`,
    String.raw`independently\s+(?:developed|develop|acquired|created|conceived)`,
    String.raw`developed[^.]{0,60}independently`,
    String.raw`already\s+(?:known|in\s+(?:its|the)\s+possession)`,
    String.raw`prior\s+possession`,
    String.raw`(?:lawfully|rightfully)\s+(?:obtained|received|acquired)`,
    String.raw`from\s+a\s+third\s+party`,
    String.raw`from\s+a\s+source\s+other\s+than`,
    String.raw`non-?confidential\s+basis`,
    String.raw`not\s+(?:otherwise\s+)?(?:bound|obligated)\s+(?:by|to)`,
  ].join("|"),
  "i",
);

/** A legal demand to disclose (ContractNLI nda-8). */
const COMPELLED_RE = new RegExp(
  [
    String.raw`(?:required|compelled|requested|ordered|obligated|obliged)\s+(?:by\s+(?:law|a\s+court|any\s+court|court|subpoena|order|regulation|government|applicable)|to\s+(?:be\s+)?disclos)`,
    String.raw`requested\s+or\s+required`,
    String.raw`required\s+(?:under|by\s+any)`,
    String.raw`obligation\s+to\s+disclose`,
    String.raw`order\s+of\s+(?:a|any)\s+(?:court|govern)`,
    String.raw`order\s+(?:to\s+disclose\s+)?issued\s+by`,
    String.raw`requirement[^.]{0,40}(?:govern|law|regulat)`,
    String.raw`legal\s+action\s+to\s+disclose`,
    String.raw`governmental\s+(?:agency|authority|body)`,
    String.raw`subpoena`,
    String.raw`court\s+order`,
    String.raw`judicial`,
    String.raw`legal\s+process`,
    String.raw`operation\s+of\s+law`,
    String.raw`(?:applicable\s+)?law\s+requires`,
  ].join("|"),
  "gi",
);
// "inform" but not "information", which is in almost every sentence of an NDA.
const NOTICE_RE = /\bnotif|\bnotice|\binform(?:s|ed|ing)?\b|\badvis/i;
/** How far (characters, each side) a notice word may sit from the legal demand. */
const NOTICE_WINDOW = 600;

function noticeBeforeCompelledDisclosure(text: string): boolean {
  for (const m of text.matchAll(COMPELLED_RE)) {
    const around = text.slice(Math.max(0, m.index - NOTICE_WINDOW), m.index + NOTICE_WINDOW);
    if (NOTICE_RE.test(around)) return true;
  }
  return false;
}

const CHECKS: Array<{ issueCode: string; provided: (text: string) => boolean }> = [
  { issueCode: "NO_RETURN_OR_DESTRUCTION", provided: (t) => RETURN_OR_DESTROY_RE.test(t) },
  { issueCode: "MISSING_EXCLUSIONS", provided: (t) => EXCLUSIONS_RE.test(t) },
  { issueCode: "COMPELLED_DISCLOSURE_NO_NOTICE", provided: noticeBeforeCompelledDisclosure },
];

// The wording above is English. In a contract in another language nothing would match and every
// protection would look missing, so the checks only run when most letters are Latin.
const LATIN_SHARE = 0.8;
function isMostlyLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  const latin = letters.filter((ch) => /\p{Script=Latin}/u.test(ch)).length;
  return letters.length > 0 && latin / letters.length >= LATIN_SHARE;
}

/** Issue codes of the protections the whole contract text does not provide. */
export function missingProtections(text: string, contractType = DEFAULT_CONTRACT_TYPE): string[] {
  if (!isMostlyLatin(text)) return [];
  const checks = getContractPack(contractType).missingProtectionChecks ?? CHECKS;
  return checks.filter((c) => !c.provided(text)).map((c) => c.issueCode);
}

/** The missing protections as SCR rows on the whole document (clauseId DOC). */
export function findMissingProtections(
  text: string,
  contractType = DEFAULT_CONTRACT_TYPE,
): ScrClause[] {
  return missingProtections(text, contractType).map((issueCode) => ({
    clauseId: DOC_CLAUSE_ID,
    heading: "Whole document",
    clauseType: DOCUMENT_CLAUSE_TYPE,
    issueCode,
    severity: "MEDIUM",
    confidence: "MEDIUM",
    injectionFlag: false,
  }));
}

/** On-device SCR from code alone: keyword rows per clause, then whole-document rows. */
export function buildKeywordScr(
  clauses: readonly Clause[],
  contractType = DEFAULT_CONTRACT_TYPE,
): ScrClause[] {
  const text = clauses.map((c) => c.text).join("\n");
  return [
    ...clauses.flatMap((c) => classifyClauseByKeywords(c, contractType)),
    ...findMissingProtections(text, contractType),
  ];
}
