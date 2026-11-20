import type { HistoryEntry } from "@/core/types";
import { bySeverity } from "@/core/severity";
import { splitPlaceholders } from "@/core/placeholders";
import { SeverityMark } from "@/components/Severity";
import { contractTypes } from "@/infra/config";
import { canExpandFindings, shortDate } from "./format";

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
  const shown = detail ? findings : findings.slice(0, TOP_COUNT);
  const canExpand = canExpandFindings(findings, TOP_COUNT);

  return (
    <li>
      <button className="hrow" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <span className="hdate">{shortDate(entry.date)}</span>
        <span className="htitle">
          <b>{entry.title}</b>
        </span>
        <span className="htag">{typeLabel}</span>
        <RiskBar entry={entry} />
        <span className="chev" aria-hidden="true">
          ›
        </span>
      </button>
      {open && (
        <div className="hexp" id={panelId}>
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
