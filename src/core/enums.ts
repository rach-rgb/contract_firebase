/**
 * Contract-analysis values shared by every contract type. Each is defined here once; JSON schemas
 * must list the same values (checked in test/core/enums.test.ts). Values that differ per contract
 * type (clause types, issue codes, check ids) live in the ContractPack JSON instead.
 */

import contractTypes from "../../shared/contract-types.json";

/** Contract type used when a caller names none; the single source is shared/contract-types.json. */
export const DEFAULT_CONTRACT_TYPE: string = contractTypes.default;

export const SEVERITIES = ["HIGH", "MEDIUM", "LOW"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** The clause was not judged: no rule matched and no model has seen it, or the model could not decide. */
export const UNKNOWN_CONFIDENCE = "UNKNOWN";
/** LOW means judged but unsure; UNKNOWN means not judged. */
export const CONFIDENCES = ["HIGH", "MEDIUM", "LOW", UNKNOWN_CONFIDENCE] as const;
export type Confidence = (typeof CONFIDENCES)[number];

export const PERSPECTIVES = ["MUTUAL", "DISCLOSING", "RECEIVING"] as const;
export type Perspective = (typeof PERSPECTIVES)[number];
export const DEFAULT_PERSPECTIVE: Perspective = "MUTUAL";

/** An SCR row for a clause with no finding: no issue, no severity. */
export const NO_ISSUE = "NONE";
export const NO_SEVERITY = "NONE";
export type ScrSeverity = Severity | typeof NO_SEVERITY;

/** Clause type of a whole-document row made by code, never of a single clause. */
export const DOCUMENT_CLAUSE_TYPE = "DOCUMENT";

/** Issue decided by the upload rules, never by a model reading the clause. */
export const INJECTION_ISSUE = "PROMPT_INJECTION_DETECTED";

/** Catch-all issue that fits a clause of any type. */
export const ANY_CLAUSE_ISSUE = "OTHER_RISK";
