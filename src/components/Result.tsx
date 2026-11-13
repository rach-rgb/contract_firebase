import { useState } from "react";
import type { Analysis, Severity } from "../lib/analyze";
import type { MaskResult } from "../lib/mask";
import { splitPlaceholders } from "../lib/segments";
import { Callout } from "./Screens";

interface Props {
  analysis: Analysis;
  masked: MaskResult;
  onRetry: () => void;
  onReset: () => void;
  onCopy: (summary: string) => void;
}

const ICON: Record<Severity, React.ReactNode> = {
  HIGH: (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 2l7 12H1z" fill="currentColor" />
    </svg>
  ),
  MEDIUM: (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.5l6.5 6.5L8 14.5 1.5 8z" fill="currentColor" />
    </svg>
  ),
  LOW: (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="currentColor" />
    </svg>
  ),
};
const NAME: Record<Severity, string> = { HIGH: "High", MEDIUM: "Medium", LOW: "Low" };

export function Result({ analysis, masked, onRetry, onReset, onCopy }: Props) {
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

  const restoredSummary = splitPlaceholders(analysis.summary)
    .map((s) => (typeof s === "string" ? s : (masked.map.get(s.placeholder) ?? s.placeholder)))
    .join("");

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
            <div className={`sev ${r.severity.toLowerCase()}`}>
              {ICON[r.severity]}
              {NAME[r.severity]}
            </div>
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
          <button className="btn" onClick={() => onCopy(restoredSummary)}>
            Copy summary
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
