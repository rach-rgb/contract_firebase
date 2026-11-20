import type { ScrClause } from "@/core/clauses";
import type { PrivacyMode, PrivacyReceipt } from "@/core/gatekeeper";
import type { Analysis, HistoryEntry, MaskResult } from "@/core/types";
import { issueLabel, perspectiveLabel, typeLabel } from "@/core/labels";
import { bySeverity } from "@/core/severity";
import { restore, splitPlaceholders } from "@/core/placeholders";
import { EVIDENCE_LABEL, WHERE } from "@/core/uiText";
import { Callout } from "@/components/Callout";
import { SeverityMark } from "@/components/Severity";
import { WhereIcon } from "@/components/Where";
import { contractTypes } from "@/infra/config";
import { DEFAULT_CONTRACT_TYPE, NO_SEVERITY, type Perspective } from "@/core/enums";
import { ClauseTable } from "./ClauseTable";
import { cloudReviewedRows, groupScrRows } from "./clauseView";
import { clauseStatuses, reviewProgress } from "./clauseStatus";
import { SEVERITY_LABEL, type Report } from "./exportReport";
import { analysisTrace, privacyFacts } from "./privacyFacts";

interface Props {
  analysis: Analysis;
  masked: MaskResult;
  scrClauses?: ScrClause[];
  receipt: PrivacyReceipt | null;
  privacyMode?: PrivacyMode;
  contractType?: string;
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
  contractType = DEFAULT_CONTRACT_TYPE,
  perspective,
  cloudPending = false,
  onRetry,
  onReset,
  meta,
  onDownload,
}: Props) {
  const onDevice = analysis.source === "on-device";
  const nanoReviewed = analysis.inferenceSource === "ON_DEVICE";
  const activeType = meta?.contractType ?? contractType;
  const activeTypeLabel = contractTypes.types.find((t) => t.id === activeType)?.label;
  const roleLabel = perspectiveLabel(activeType, perspective);

  const view = (text: string) =>
    splitPlaceholders(text).map((seg, i) => {
      if (typeof seg === "string") return seg;
      const original = masked.map.get(seg.placeholder);
      if (original === undefined) return seg.placeholder;
      return (
        <span
          key={i}
          className="rest"
          title={`Restored ${WHERE.device.sentence} from ${seg.placeholder}`}
        >
          {original}
        </span>
      );
    });

  const n = { HIGH: 0, MEDIUM: 0, LOW: 0 };
  analysis.risks.forEach((r) => n[r.severity]++);
  const count = analysis.risks.length;
  const groups = groupScrRows(scrClauses);
  const statuses = cloudPending ? clauseStatuses(groups, receipt, true) : undefined;
  const progress = statuses ? reviewProgress(statuses) : { done: 0, total: groups.length };

  /** The report with real names restored. It is built here and saved to the device only. */
  const download = () => {
    if (!meta) return;
    const real = (text: string) => restore(text, masked.map);
    onDownload({
      title: meta.title,
      contractType: contractTypes.types.find((t) => t.id === meta.contractType)?.label ?? "",
      date: meta.date,
      source: analysis.source,
      inferenceSource: (analysis as { inferenceSource?: "IN_CLOUD" | "ON_DEVICE" }).inferenceSource,
      findings: bySeverity(analysis.risks).map((r) => ({
        severity: r.severity,
        clauseRef: r.clauseRef && real(r.clauseRef),
        issue: real(r.issue),
        suggestion: r.suggestion && real(r.suggestion),
      })),
      clauseGroups: groups.map((g) => ({
        heading: real(g.heading),
        rows: g.rows.map((r) => ({
          topic: typeLabel(r.clauseType),
          finding: issueLabel(r.issueCode),
          risk: r.severity === NO_SEVERITY ? "None" : SEVERITY_LABEL[r.severity],
        })),
      })),
    });
  };

  return (
    <div className="result">
      <h1>
        {cloudPending ? "Initial screening" : onDevice ? "Quick analysis" : "Analysis"}
        {onDevice && !cloudPending && <span className="badge">Made on this device</span>}
        {nanoReviewed && !onDevice && !cloudPending && (
          <span className="badge">Reviewed {WHERE.device.sentence}</span>
        )}
      </h1>
      <p className="result-meta">
        {activeTypeLabel ? `${activeTypeLabel} · ${roleLabel}` : roleLabel}
      </p>
      {cloudPending && (
        <Callout
          kind="info"
          title={`Review in progress… ${progress.done} of ${progress.total} clauses reviewed`}
        >
          Findings so far are preliminary. The highlighted clause is being analyzed right now.
        </Callout>
      )}
      {onDevice &&
        !cloudPending &&
        (() => {
          const reason = analysis.fallbackReason ?? receipt?.fallbackReason;
          const title =
            reason === "quota"
              ? "Daily online AI limit reached."
              : reason === "timeout"
                ? "Online review timed out."
                : "Online analysis wasn’t available.";
          return (
            <Callout kind="warn" title={title}>
              Showing the review made {WHERE.device.sentence} instead. It was done one part at a
              time, so it may miss issues or have fewer suggested changes.{" "}
              <button className="btn text" onClick={onRetry}>
                Try online again
              </button>
            </Callout>
          );
        })()}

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
      </div>

      <ul className="risks">
        {analysis.risks.map((r, i) => (
          <li key={i} className="risk">
            <SeverityMark severity={r.severity} />
            <div>
              <div className="risk-head">
                {r.clauseRef && <h3>{view(r.clauseRef)}</h3>}
                {r.evidence && (
                  <span className={`evid ${r.evidence}`}>
                    {r.evidence === "ask_device" && <WhereIcon kind="device" />}
                    {r.evidence === "get_clause" && <WhereIcon kind="cloud" />}
                    {EVIDENCE_LABEL[r.evidence]}
                  </span>
                )}
              </div>
              {r.issueCode && <p className="risk-issue">{issueLabel(r.issueCode)}</p>}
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

      {scrClauses.length > 0 && (
        <ClauseTable
          scrClauses={scrClauses}
          strict={(receipt?.mode ?? privacyMode) === "strict"}
          statuses={statuses}
          cloudReviewed={cloudReviewedRows(analysis)}
          view={view}
        />
      )}

      {receipt && (
        <section className="receipt" aria-label="Privacy summary">
          <h2>Privacy summary</h2>
          <dl className="receipt-stats">
            {privacyFacts(receipt).map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
          <details className="how-analyzed">
            <summary>How this was analyzed</summary>
            <dl className="how-analyzed-list">
              {analysisTrace(receipt).map((item) => (
                <div key={item.label}>
                  <dt>{item.label}</dt>
                  <dd>{item.value}</dd>
                </div>
              ))}
            </dl>
          </details>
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
      </div>
    </div>
  );
}
