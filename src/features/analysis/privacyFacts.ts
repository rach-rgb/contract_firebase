import type { PrivacyReceipt } from "@/core/gatekeeper";
import { WHERE } from "@/core/uiText";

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
