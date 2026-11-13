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

export const sourceLabel = (s: "pattern" | "model") =>
  s === "pattern" ? "a pattern rule" : "the on-device model";
