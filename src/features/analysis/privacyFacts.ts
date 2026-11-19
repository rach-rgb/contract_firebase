import type { PrivacyReceipt } from "@/core/gatekeeper";
import { MODE_TEXT, WHERE } from "@/core/uiText";

/** The sharing mode and where the review ran, as label/value pairs for the Privacy summary card. */
export function privacyFacts(receipt: PrivacyReceipt): { label: string; value: string }[] {
  const onDevice =
    receipt.inferenceSource === "ON_DEVICE" ||
    (receipt.inferenceSource === undefined && receipt.totalBytesSent === 0);
  const usedAskDevice = receipt.entries.some(
    (e) => e.step === "ask_device" && e.status === "local-only",
  );
  const mode = MODE_TEXT[receipt.mode].name;
  const sharedValue =
    receipt.mode === "strict"
      ? usedAskDevice
        ? `${mode}: some questions were answered ${WHERE.device.sentence} (no contract text sent)`
        : `${mode}: the online AI got only clause topics`
      : `${mode}: clause topics, plus clause text with sensitive info hidden when needed`;
  return [
    { label: "Shared with the online AI", value: sharedValue },
    {
      label: "Reviewed",
      value: onDevice ? WHERE.device.label : "By the online AI",
    },
  ];
}
