import type { PrivacyReceipt, PrivacyReceiptEntry } from "@/core/gatekeeper";

export interface ReceiptLog {
  receipt: PrivacyReceipt;
  /** Append an entry and report a snapshot of the receipt. */
  record: (entry: PrivacyReceiptEntry) => void;
  /** Report a snapshot of the receipt without adding an entry. */
  notify: () => void;
}

/** Wrap a receipt so each change is reported to `onReceipt` as an immutable snapshot. */
export function createReceiptLog(
  receipt: PrivacyReceipt,
  onReceipt?: (receipt: PrivacyReceipt) => void,
): ReceiptLog {
  const notify = () => onReceipt?.({ ...receipt, entries: [...receipt.entries] });
  return {
    receipt,
    notify,
    record: (entry) => {
      receipt.entries.push(entry);
      notify();
    },
  };
}
