import type { PrivacyReceipt, PrivacyReceiptEntry } from "@/core/gatekeeper";
import { BLOCKED_STEP, GENERIC_STEP, STEP_PHRASES } from "@/core/uiText";

const FIRST_STATUS = STEP_PHRASES.initial_scr;

/** One plain sentence for a step; internal step names and clause ids stay off the screen. */
function describe(e: PrivacyReceiptEntry): string {
  if (e.status === "blocked") return BLOCKED_STEP;
  return STEP_PHRASES[e.step] ?? GENERIC_STEP;
}

/**
 * Shown while the clause topics are prepared on this device. The online review then runs on the
 * result screen; if it fails, that screen shows the review made on this device and says why.
 */
export function Analyzing({ receipt }: { receipt?: PrivacyReceipt | null }) {
  const lastEntry = receipt?.entries[receipt.entries.length - 1];
  const statusText = lastEntry ? describe(lastEntry) : FIRST_STATUS;
  return (
    <>
      <h1>Analyzing your contract</h1>
      <p className="lead">
        The online AI first sees only clause topics.
        <br />
        Sensitive info is always hidden.
      </p>
      <div className="dl">
        <div className="dl-top">
          <span role="status">{statusText}</span>
          {receipt && <span>{receipt.totalBytesSent} B sent</span>}
        </div>
        <div className="track cloud ind">
          <i />
        </div>
      </div>
    </>
  );
}
