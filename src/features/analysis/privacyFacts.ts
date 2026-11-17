import type { PrivacyReceipt } from "@/core/gatekeeper";

/** The sharing mode and where the review ran, as label/value pairs for the Privacy summary card. */
export function privacyFacts(receipt: PrivacyReceipt): { label: string; value: string }[] {
  const onDevice =
    receipt.inferenceSource === "ON_DEVICE" ||
    (receipt.inferenceSource === undefined && receipt.totalBytesSent === 0);
  return [
    {
      label: "Sharing mode",
      value:
        receipt.mode === "strict"
          ? "Strict: clause summaries only"
          : "Standard: summaries + masked text when needed",
    },
    {
      label: "Reviewed on",
      value: onDevice ? "This device (Gemini Nano)" : "Gemini in the cloud",
    },
  ];
}
