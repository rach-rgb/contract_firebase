import type { PrivacyReceipt } from "@/core/gatekeeper";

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
    const statusText = lastEntry
      ? `${lastEntry.step}${lastEntry.clauseId ? ` (${lastEntry.clauseId})` : ""} — ${lastEntry.status}`
      : "Sending SCR metadata to Gemini";
    return (
      <>
        <h1>Running hybrid analysis</h1>
        <p className="lead">
          Gemini starts from structured clause metadata (SCR) only. Sensitive values never leave
          this tab unmasked.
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
        {receipt && receipt.entries.length > 0 && (
          <ul className="receipt-live">
            {receipt.entries.map((e, i) => (
              <li key={i}>
                <strong>{e.step}</strong>
                {e.clauseId ? ` (${e.clauseId})` : ""}: {e.status}, {e.bytesSent} B
                {e.note ? ` · ${e.note}` : ""}
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }
  const pct = total ? (done / total) * 100 : 0;
  return (
    <>
      <h1>The cloud didn’t reply, so we’re analyzing on your device</h1>
      <p className="lead">
        This quick analysis is shorter and less thorough. It runs in parts, and{" "}
        <strong>nothing more is sent.</strong>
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
