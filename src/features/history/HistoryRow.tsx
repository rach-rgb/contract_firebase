import type { HistoryEntry } from "@/core/types";
import { totalFindings } from "@/core/historyEntry";
import { bySeverity } from "@/core/severity";
import { splitPlaceholders } from "@/core/placeholders";
import { SeverityMark } from "@/components/Severity";
import { contractTypes } from "@/infra/config";
import { shortDate } from "./format";

/** Findings shown before "Show detail". */
const TOP_COUNT = 3;

function Masked({ text }: { text: string }) {
  return splitPlaceholders(text).map((seg, i) =>
    typeof seg === "string" ? (
      seg
    ) : (
      <span key={i} className="tok static">
        {seg.placeholder}
      </span>
    ),
  );
}

function RiskBar({ entry }: { entry: HistoryEntry }) {
  const { HIGH, MEDIUM, LOW } = entry.counts;
  const total = HIGH + MEDIUM + LOW;
  return (
    <span className="hrisk">
      <span className="sevbar" aria-hidden="true">
        {HIGH > 0 && <i style={{ flex: HIGH, background: "var(--high)" }} />}
        {MEDIUM > 0 && <i style={{ flex: MEDIUM, background: "var(--med)" }} />}
        {LOW > 0 && <i style={{ flex: LOW, background: "var(--low)" }} />}
      </span>
      <small>{total === 0 ? "No risks" : `▲ ${HIGH} high  ◆ ${MEDIUM} medium  ● ${LOW} low`}</small>
    </span>
  );
}

interface Props {
  entry: HistoryEntry;
  open: boolean;
  detail: boolean;
  onToggle: () => void;
  onDetail: () => void;
  onDownload: () => void;
  onRemove: () => void;
}

export function HistoryRow({
  entry,
  open,
  detail,
  onToggle,
  onDetail,
  onDownload,
  onRemove,
}: Props) {
  const panelId = `h-${entry.id}`;
  const typeLabel = contractTypes.types.find((t) => t.id === entry.contractType)?.label ?? "";
  const findings = bySeverity(entry.findings);
  const total = totalFindings(entry);
  const shown = detail ? findings : findings.slice(0, TOP_COUNT);
  const canExpand = findings.length > TOP_COUNT;

  return (
    <li>
      <button className="hrow" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <span className="hdate">{shortDate(entry.date)}</span>
        <span className="htitle">
          <b>{entry.title}</b>
          <small>
            {entry.maskCount} masked {entry.maskCount === 1 ? "value" : "values"}
          </small>
        </span>
        <span className="htag">{typeLabel}</span>
        <RiskBar entry={entry} />
        <span className={`hsrc ${entry.source === "on-device" ? "dev" : ""}`}>
          {entry.source === "on-device" ? "Quick analysis" : "Gemini"}
        </span>
        <span className="chev" aria-hidden="true">
          ›
        </span>
      </button>
      {open && (
        <div className="hexp" id={panelId}>
          <p className="hnote">
            Shown with placeholders. Real names were erased when that tab closed.
          </p>
          <p className="hsum">
            <Masked text={entry.summary} />
          </p>
          <h3>
            {findings.length === 0
              ? "No findings were saved"
              : detail
                ? `All ${findings.length} saved findings, highest risk first`
                : canExpand
                  ? `Top ${TOP_COUNT} of ${findings.length} findings, highest risk first`
                  : `${findings.length} ${findings.length === 1 ? "finding" : "findings"}, highest risk first`}
          </h3>
          <ul className="hfind">
            {shown.map((f, i) => (
              <li key={i}>
                <SeverityMark severity={f.severity} />
                <div>
                  <p className="hissue">
                    <Masked text={f.issue} />
                    {f.clauseRef && <span className="hclause">{f.clauseRef}</span>}
                  </p>
                  {detail && f.suggestion && (
                    <p className="hfix">
                      <b>Suggested change</b> <Masked text={f.suggestion} />
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {detail && findings.length < total && (
            <p className="hnote">
              Only {findings.length} of {total} findings fit in this browser’s cookie.
            </p>
          )}
          <div className="actions">
            {canExpand && (
              <button className="btn sm" aria-expanded={detail} onClick={onDetail}>
                {detail ? "Show less" : "Show detail"}
              </button>
            )}
            <button className="btn sm" onClick={onDownload}>
              Download report (.md)
            </button>
            <button className="btn line sm" onClick={onRemove}>
              Remove from history
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
