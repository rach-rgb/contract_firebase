import { useState } from "react";
import type { ScrClause } from "@/core/clauses";
import type { PrivacyMode, PrivacyReceipt } from "@/core/gatekeeper";
import type { Analysis, HistoryEntry, MaskResult } from "@/core/types";
import { bySeverity } from "@/core/severity";
import { restore, splitPlaceholders } from "@/core/placeholders";
import { Callout } from "@/components/Callout";
import { SeverityMark } from "@/components/Severity";
import { contractTypes } from "@/infra/config";
import type { Perspective } from "./agent";
import { deriveClauseCloudStatus } from "./clauseView";
import type { Report } from "./exportReport";
import { VerifierNote } from "./VerifierNote";

interface Props {
  analysis: Analysis;
  masked: MaskResult;
  scrClauses?: ScrClause[];
  receipt: PrivacyReceipt | null;
  privacyMode?: PrivacyMode;
  perspective: Perspective;
  cloudPending?: boolean;
  onRetry: () => void;
  onReset: () => void;
  /** Entry of this analysis; supplies the report title, date and type. */
  meta: HistoryEntry | null;
  onDownload: (report: Report) => void;
}

export function Result({
  analysis,
  masked,
  scrClauses = [],
  receipt,
  privacyMode,
  perspective: _perspective,
  cloudPending = false,
  onRetry,
  onReset,
  meta,
  onDownload,
}: Props) {
  const [raw, setRaw] = useState(false);
  const onDevice = analysis.source === "on-device";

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

  /** The report with real names restored. It is built here and saved to the device only. */
  const download = () => {
    if (!meta) return;
    const real = (text: string) => restore(text, masked.map);
    onDownload({
      title: meta.title,
      contractType: contractTypes.types.find((t) => t.id === meta.contractType)?.label ?? "",
      date: meta.date,
      source: analysis.source,
      summary: real(analysis.summary),
      findings: bySeverity(analysis.risks).map((r) => ({
        severity: r.severity,
        clauseRef: r.clauseRef && real(r.clauseRef),
        issue: real(r.issue),
        suggestion: r.suggestion && real(r.suggestion),
      })),
    });
  };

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
      {!cloudPending && <VerifierNote check={analysis.verifier} />}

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

      {scrClauses.length > 0 &&
        (() => {
          const isStrict = (receipt?.mode ?? privacyMode) === "strict";
          return (
            <details className="clauses-view">
              <summary>What Gemini saw ({scrClauses.length} clauses)</summary>
              {isStrict && (
                <p className="opt-hint">
                  Strict mode: clause headings and text stay local only; only structured metadata
                  was shared.
                </p>
              )}
              <div className="clauses-table-wrap">
                <table className="clauses-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Heading</th>
                      <th>Type</th>
                      <th>Issue</th>
                      <th>Severity</th>
                      <th>Confidence</th>
                      <th>Cloud exposure</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scrClauses.map((c) => {
                      const cloud = deriveClauseCloudStatus(c.clauseId, receipt);
                      return (
                        <tr key={c.clauseId}>
                          <td>{c.clauseId}</td>
                          <td>
                            {view(c.heading)}
                            {isStrict && <span className="badge">Local only</span>}
                          </td>
                          <td>{c.clauseType}</td>
                          <td>{c.issueCode}</td>
                          <td>
                            {c.severity === "NONE" ? (
                              <span className="sev-none">None</span>
                            ) : (
                              <SeverityMark severity={c.severity} />
                            )}
                          </td>
                          <td>{c.confidence}</td>
                          <td>
                            <span className={`cloud-pill is-${cloud.kind}`}>{cloud.label}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          );
        })()}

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
          <button className="btn" disabled={!meta} onClick={download}>
            Download report (.md)
          </button>
          <button className="btn line" onClick={onReset}>
            Analyze another file
          </button>
        </div>
        <p>
          {raw
            ? "Placeholders are shown as the cloud returned them."
            : "Real names are restored in this tab only."}{" "}
          The downloaded report contains real names; keep the file private. Results disappear when
          you close or refresh the page.
        </p>
      </div>
    </div>
  );
}
