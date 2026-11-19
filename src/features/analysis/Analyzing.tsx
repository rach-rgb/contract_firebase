import type { PrivacyReceipt, PrivacyReceiptEntry } from "@/core/gatekeeper";
import { BLOCKED_STEP, GENERIC_STEP, STEP_PHRASES, WHERE } from "@/core/uiText";

const FIRST_STATUS = STEP_PHRASES.initial_scr;

/** One plain sentence for a step; internal step names and clause ids stay off the screen. */
function describe(e: PrivacyReceiptEntry): string {
  if (e.status === "blocked") return BLOCKED_STEP;
  return STEP_PHRASES[e.step] ?? GENERIC_STEP;
}

export function Analyzing({
  fallback,
  done,
  total,
  receipt,
}: {
  fallback: boolean;
  done: number;
  total: number;
  receipt?: PrivacyReceipt | null;
}) {
  if (!fallback) {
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
  const pct = total ? (done / total) * 100 : 0;
  return (
    <>
      <h1>The online AI didn’t reply, so we’re analyzing {WHERE.device.sentence}</h1>
      <p className="lead">
        This quick analysis is shorter and less thorough.
        <br />
        <strong>Nothing more is sent.</strong>
      </p>
      <div className="dl">
        <div className="dl-top">
          <span role="status">
            {total ? `Reading part ${Math.min(done + 1, total)} of ${total}` : "Starting…"}
          </span>
          <span>{Math.round(pct)}%</span>
        </div>
        <div className="track">
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>
    </>
  );
}
