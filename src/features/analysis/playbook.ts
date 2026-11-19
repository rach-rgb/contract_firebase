import { getContractPack } from "@/core/packs";
import { ANY_CLAUSE_ISSUE, DEFAULT_PERSPECTIVE, type Perspective } from "@/core/enums";

/** The playbook's negotiating position for an issue, from the chosen side. Added locally only. */
export function playbookPosition(
  issueCode: string,
  perspective: Perspective,
  contractType = "nda",
): string | undefined {
  const entry = getContractPack(contractType).playbook[issueCode];
  if (!entry) return undefined;
  const col = perspective === DEFAULT_PERSPECTIVE ? "standard" : perspective;
  return entry[col] ?? entry.standard;
}

/** Every playbook wording of an issue, used to spot a model that copied one as its "issue". */
export function playbookTexts(issueCode: string, contractType = "nda"): string[] {
  return Object.values(getContractPack(contractType).playbook[issueCode] ?? {});
}

/** One sentence saying what is risky about an issue. */
export function issueDescription(issueCode: string, contractType = "nda"): string {
  const descriptions = getContractPack(contractType).issueDescriptions;
  return descriptions[issueCode] ?? descriptions[ANY_CLAUSE_ISSUE];
}
