import type { PrivacyReceipt } from "@/core/gatekeeper";
import { MODE_TEXT, WHERE } from "@/core/uiText";

const NOTHING_SENT = `Nothing. Your contract stayed ${WHERE.device.sentence}.`;
const WORDING_STAYED = `The wording of your contract stayed ${WHERE.device.sentence}.`;

/** Yes/no answers checked on this device and returned to the online AI. They hold no wording. */
function deviceAnswers(receipt: PrivacyReceipt): string {
  const n = receipt.entries.filter(
    (e) => e.step === "ask_device" && e.status === "local-only",
  ).length;
  return n === 0
    ? ""
    : ` and ${n} yes/no ${n === 1 ? "answer" : "answers"} from checks ${WHERE.device.sentence}`;
}

/** Who reviewed the contract and what left this device, as label/value pairs for the Privacy summary. */
export function privacyFacts(receipt: PrivacyReceipt): { label: string; value: string }[] {
  const onDevice =
    receipt.inferenceSource === "ON_DEVICE" ||
    (receipt.inferenceSource === undefined && receipt.totalBytesSent === 0);
  const answers = deviceAnswers(receipt);
  const sent =
    receipt.totalBytesSent === 0
      ? NOTHING_SENT
      : receipt.mode === "standard" && receipt.clausesSent > 0
        ? `Clause topics${answers}, plus the text of ${receipt.clausesSent} of ${receipt.totalClauses} clauses with names, numbers and amounts hidden.`
        : `Clause topics${answers || " only"}. ${WORDING_STAYED}`;
  return [
    { label: "Reviewed by", value: onDevice ? "This device" : "The online AI" },
    { label: "Sent to the online AI", value: sent },
  ];
}

/** Technical breakdown for the collapsible "How this was analyzed" panel. */
export function analysisTrace(receipt: PrivacyReceipt): { label: string; value: string }[] {
  const onDevice =
    receipt.inferenceSource === "ON_DEVICE" ||
    (receipt.inferenceSource === undefined && receipt.totalBytesSent === 0);
  const scrEntry = receipt.entries.find((e) => e.step === "initial_scr");
  const askCount = receipt.entries.filter(
    (e) => e.step === "ask_device" && e.status === "local-only",
  ).length;
  const getEntries = receipt.entries.filter((e) => e.step === "get_clause" && e.status === "sent");
  const getBytes = getEntries.reduce((sum, e) => sum + e.bytesSent, 0);
  const blockedCount = receipt.entries.filter((e) => e.status === "blocked").length;
  const hasVerifier = receipt.entries.some((e) => e.step === "verifier");
  const hasFallback = receipt.entries.some((e) => e.step === "cloud_fallback");

  const steps: string[] = [];
  if (scrEntry) {
    steps.push(
      scrEntry.status === "blocked" ? "SCR (blocked)" : `SCR (${scrEntry.bytesSent} B metadata)`,
    );
  }
  if (askCount > 0) steps.push(`ask_device ×${askCount} (on-device YES/NO)`);
  if (getEntries.length > 0) steps.push(`get_clause ×${getEntries.length} (${getBytes} B masked)`);
  if (blockedCount > 0) steps.push(`Gatekeeper blocked ×${blockedCount}`);
  if (hasFallback) steps.push("Gemini Nano fallback");
  else if (onDevice) steps.push("Gemini Nano (on-device)");
  if (hasVerifier || !onDevice) steps.push("Local verifier");
  if (steps.length === 0) steps.push("Local rule engine");

  return [
    { label: "Mode", value: MODE_TEXT[receipt.mode].name },
    {
      label: "Engine",
      value: onDevice
        ? "On-device (Gemini Nano + local rules)"
        : "Hybrid (Online Gemini + local Gatekeeper & Verifier)",
    },
    { label: "Pipeline", value: steps.join(" → ") },
    {
      label: "Outbound budget",
      value: `${receipt.totalBytesSent} B total · ${receipt.clausesSent}/${receipt.totalClauses} clauses · ${receipt.totalCanaryHits} canary ${receipt.totalCanaryHits === 1 ? "hit" : "hits"}`,
    },
  ];
}
