import { useState } from "react";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import type { Analysis, MaskResult } from "@/core/types";
import { restore, splitPlaceholders } from "@/core/placeholders";
import { Callout } from "@/components/Callout";
import { SeverityMark } from "@/components/Severity";
import type { Perspective } from "./agent";
import { formatMarkdownReport } from "./report";

interface Props {
  analysis: Analysis;
  masked: MaskResult;
  receipt: PrivacyReceipt | null;
  perspective: Perspective;
  cloudPending?: boolean;
  onRetry: () => void;
  onReset: () => void;
  onCopy: (summary: string) => void;
}

export function Result({
  analysis,
  masked,
  receipt,
  perspective,
  cloudPending = false,
  onRetry,
  onReset,
  onCopy,
}: Props) {
  const [raw, setRaw] = useState(false);
  const onDevice = analysis.source === "on-device";

  function downloadMarkdown() {
    const md = formatMarkdownReport(analysis, receipt, perspective, (t) => restore(t, masked.map));
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nda-analysis-report.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  const view = (text: string) =>
    splitPlaceholders(text).map((seg, i) => {
      if (typeof seg === "string") return seg;
      const original = masked.map.get(seg.placeholder);
      if (raw || original === undefined)
        return raw ? (
          <span key={i} className="tok static">
            {seg.placeholder}
          </span>
        ) : (
          seg.placeholder
        );
      return (
        <span key={i} className="rest" title={`Restored on this device from ${seg.placeholder}`}>
          {original}
        </span>
      );
    });

  const n = { HIGH: 0, MEDIUM: 0, LOW: 0 };
  analysis.risks.forEach((r) => n[r.severity]++);
  const count = analysis.risks.length;

  return (
    <div className="result">
      <h1>
        {cloudPending ? "Initial screening" : onDevice ? "Quick analysis" : "Analysis"}
        {onDevice && !cloudPending && <span className="badge">Made on this device</span>}
      </h1>
      {cloudPending && (
        <Callout kind="info" title="Cloud review in progress…">
          Showing immediate on-device SCR findings below while Gemini reviews the metadata.
        </Callout>
      )}
      {onDevice &&
        !cloudPending &&
        (() => {
          const reason = analysis.fallbackReason ?? receipt?.fallbackReason;
          const title =
            reason === "quota"
              ? "Daily cloud quota reached."
              : reason === "timeout"
                ? "Cloud review timed out."
                : "Cloud analysis wasn’t available.";
          return (
            <Callout kind="warn" title={title}>
              Showing the on-device review instead. This shorter review was made on your device, one
              part at a time, so it may miss issues or have fewer suggested changes.{" "}
              <button className="btn text" onClick={onRetry}>
                Try the cloud again
              </button>
            </Callout>
          );
        })()}

      <p className="summary">{view(analysis.summary)}</p>

      <p className="sevtxt">
        {count === 0
          ? "No risks found"
          : `${count} ${count === 1 ? "risk" : "risks"}: ${n.HIGH} high, ${n.MEDIUM} medium, ${n.LOW} low`}
      </p>
      {count > 0 && (
        <div className="sevbar" aria-hidden="true">
          {n.HIGH > 0 && <i style={{ flex: n.HIGH, background: "var(--high)" }} />}
          {n.MEDIUM > 0 && <i style={{ flex: n.MEDIUM, background: "var(--med)" }} />}
          {n.LOW > 0 && <i style={{ flex: n.LOW, background: "var(--low)" }} />}
        </div>
      )}

      <div className="toolbar">
        <h2>Risks to review</h2>
        <div className="seg" role="group" aria-label="Name display">
          <button className="is-dev" aria-pressed={!raw} onClick={() => setRaw(false)}>
            Real names
          </button>
          <button className="is-cloud" aria-pressed={raw} onClick={() => setRaw(true)}>
            As Gemini wrote it
          </button>
        </div>
      </div>

      <ul className="risks">
        {analysis.risks.map((r, i) => (
          <li key={i} className="risk">
            <SeverityMark severity={r.severity} />
            <div>
              {r.clauseRef && <h3>{view(r.clauseRef)}</h3>}
              {r.evidence && (
                <p className="evidence">
                  Evidence:{" "}
                  {r.evidence === "ask_device"
                    ? "Verified on-device (ask_device)"
                    : r.evidence === "get_clause"
                      ? "Masked clause inspected (get_clause)"
                      : "SCR screening"}
                </p>
              )}
              <p>{view(r.issue)}</p>
              {r.suggestion && (
                <p className="sugg">
                  <b>Playbook position</b> {view(r.suggestion)}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>

      {receipt && (
        <section className="receipt" aria-label="Privacy Receipt">
          <h2>Privacy Receipt</h2>
          <dl className="receipt-stats">
            <div>
              <dt>Mode</dt>
              <dd>{receipt.mode === "strict" ? "Strict (SCR only)" : "Standard (Hybrid)"}</dd>
            </div>
            <div>
              <dt>Bytes sent to cloud</dt>
              <dd>{receipt.totalBytesSent} B</dd>
            </div>
            <div>
              <dt>Clauses sent</dt>
              <dd>
                {receipt.clausesSent} / {receipt.totalClauses}
              </dd>
            </div>
            <div>
              <dt>Canary hits</dt>
              <dd>{receipt.totalCanaryHits}</dd>
            </div>
          </dl>
          {receipt.entries.length > 0 && (
            <details className="receipt-log">
              <summary>Outbound log ({receipt.entries.length} steps)</summary>
              <ul>
                {receipt.entries.map((entry, idx) => (
                  <li key={idx}>
                    <strong>{entry.step}</strong>
                    {entry.clauseId ? ` (${entry.clauseId})` : ""} — {entry.status},{" "}
                    {entry.bytesSent} B, {entry.canaryHits} canary hits
                    {entry.note ? ` · ${entry.note}` : ""}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      <div className="after">
        <div className="actions">
          <button className="btn" onClick={() => onCopy(restore(analysis.summary, masked.map))}>
            Copy summary
          </button>
          <button className="btn line" onClick={downloadMarkdown}>
            Download .md report
          </button>
          <button className="btn line" onClick={onReset}>
            Analyze another file
          </button>
        </div>
        <p>
          {raw
            ? "Placeholders are shown as the cloud returned them."
            : "Real names are restored in this tab only."}{" "}
          Results disappear when you close or refresh the page.
        </p>
      </div>
    </div>
  );
}
