import { playbook, scr } from "@/infra/config";
import type { Perspective } from "@/infra/modelParams";

type PlaybookEntry = Record<string, string>;
const entries = playbook as Record<string, PlaybookEntry>;
const descriptions = scr.issueDescriptions as Record<string, string>;

/** The playbook's negotiating position for an issue, from the chosen side. Added locally only. */
export function playbookPosition(issueCode: string, perspective: Perspective): string | undefined {
  const entry = entries[issueCode];
  if (!entry) return undefined;
  const col = perspective === "MUTUAL" ? "standard" : perspective;
  return entry[col] ?? entry.standard;
}

/** Every playbook wording of an issue, used to spot a model that copied one as its "issue". */
export function playbookTexts(issueCode: string): string[] {
  return Object.values(entries[issueCode] ?? {});
}

/** One sentence saying what is risky about an issue. */
export function issueDescription(issueCode: string): string {
  return descriptions[issueCode] ?? descriptions.OTHER_RISK;
}
