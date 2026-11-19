import type { PrivacyReceipt } from "@/core/gatekeeper";
import { ON_DEVICE_MODEL_LABEL } from "@/infra/config";

/** The sharing mode and where the review ran, as label/value pairs for the Privacy summary card. */
export function privacyFacts(receipt: PrivacyReceipt): { label: string; value: string }[] {
  const onDevice =
    receipt.inferenceSource === "ON_DEVICE" ||
    (receipt.inferenceSource === undefined && receipt.totalBytesSent === 0);
  const usedAskDevice = receipt.entries.some(
    (e) => e.step === "ask_device" && e.status === "local-only",
  );
  const strictValue = usedAskDevice
    ? "Strict: clause summaries + on-device yes/no checks (0 contract bytes)"
    : "Strict: clause summaries only";
  return [
    {
      label: "Sharing mode",
      value:
        receipt.mode === "strict" ? strictValue : "Standard: summaries + masked text when needed",
    },
    {
      label: "Reviewed on",
      value: onDevice ? `This device (${ON_DEVICE_MODEL_LABEL})` : "Gemini in the cloud",
    },
  ];
}
