import { NO_ISSUE, type Perspective } from "@/core/enums";
import type { MaskSource } from "@/core/types";

const DEFAULT_PERSPECTIVES: readonly { id: Perspective; label: string }[] = [
  { id: "MUTUAL", label: "Mutual" },
  { id: "DISCLOSING", label: "Disclosing" },
  { id: "RECEIVING", label: "Receiving" },
];

const PERSPECTIVES_BY_TYPE: Record<string, readonly { id: Perspective; label: string }[]> = {
  nda: DEFAULT_PERSPECTIVES,
  msa: [
    { id: "MUTUAL", label: "Mutual" },
    { id: "DISCLOSING", label: "Customer" },
    { id: "RECEIVING", label: "Provider" },
  ],
};

export const perspectivesFor = (contractType: string) =>
  PERSPECTIVES_BY_TYPE[contractType] ?? DEFAULT_PERSPECTIVES;

export const perspectiveLabel = (contractType: string, perspective: Perspective): string =>
  perspectivesFor(contractType).find((p) => p.id === perspective)?.label ?? perspective;

const LABELS: Record<string, string> = {
  PARTY: "Party",
  PERSON: "Person",
  ADDRESS: "Address",
  CONTACT: "Contact",
  ID_NUMBER: "ID number",
  ACCOUNT: "Account",
  AMOUNT: "Amount",
  DATE: "Date",
  PROJECT: "Project",
  OTHER: "Other",
};

export function typeLabel(type: string): string {
  return LABELS[type] ?? type.charAt(0) + type.slice(1).toLowerCase().replace(/_/g, " ");
}

/** Reader-facing name of a clause issue code; "NONE" means the clause raised no issue. */
export const issueLabel = (code: string) => (code === NO_ISSUE ? "No issue" : typeLabel(code));

export const sourceLabel = (s: MaskSource) =>
  s === "pattern" ? "a built-in rule" : s === "model" ? "an automatic check" : "you";
