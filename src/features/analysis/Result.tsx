import { useState } from "react";
import type { Analysis, HistoryEntry, MaskResult } from "@/core/types";
import { bySeverity } from "@/core/severity";
import { restore, splitPlaceholders } from "@/core/placeholders";
import { Callout } from "@/components/Callout";
import { SeverityMark } from "@/components/Severity";
import { contractTypes } from "@/infra/config";
import type { Report } from "./exportReport";

interface Props {
  analysis: Analysis;
  masked: MaskResult;
  onRetry: () => void;
  onReset: () => void;
  /** Entry of this analysis; supplies the report title, date and type. */
  meta: HistoryEntry | null;
  onDownload: (report: Report) => void;
}

export function Result({ analysis, masked, onRetry, onReset, meta, onDownload }: Props) {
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
        {onDevice ? "Quick analysis" : "Analysis"}
        {onDevice && <span className="badge">Made on this device</span>}
      </h1>
      {onDevice && (
        <Callout kind="warn" title="Cloud analysis wasn’t available.">
          This shorter review was made on your device, one part at a time. It may miss issues and
          has fewer suggested changes.{" "}
          <button className="btn text" onClick={onRetry}>
            Try the cloud again
          </button>
        </Callout>
      )}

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
              <p>{view(r.issue)}</p>
              {r.suggestion && (
                <p className="sugg">
                  <b>Suggested change</b> {view(r.suggestion)}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>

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
