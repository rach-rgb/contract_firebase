import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { budgets, contractTypes } from "@/infra/config";
import { shouldSkipSetup, subscribeDebug } from "@/infra/debug";
import { DebugPanel } from "@/infra/debug/DebugPanel";
import { checkEnvironment } from "@/features/setup/env";
import { firebaseConfigured } from "@/infra/firebase";
import { SAMPLE_NDA } from "@/features/upload/sample";
import type { HistoryEntry } from "@/core/types";
import { useWorkflow } from "./useWorkflow";
import { Rail } from "@/components/Rail";
import { Header } from "@/components/Header";
import { historyUsage } from "@/infra/historyStore";
import { Home } from "@/features/history/Home";
import { Callout } from "@/components/Callout";
import { Setup } from "@/features/setup/Setup";
import { Unsupported } from "@/features/setup/Unsupported";
import { Upload } from "@/features/upload/Upload";
import { Masking } from "@/features/masking/Masking";
import { Analyzing } from "@/features/analysis/Analyzing";
import { Review } from "@/features/masking/Review";
import { Result } from "@/features/analysis/Result";
import { downloadFile, downloadMarkdown } from "@/infra/download";
import {
  buildReport,
  buildReportsZip,
  reportFileName,
  reportOf,
  type Report,
} from "@/features/analysis/exportReport";

const typeLabel = (id: string) => contractTypes.types.find((t) => t.id === id)?.label ?? "";
const kbOf = (text: string) => (new Blob([text]).size / 1024).toFixed(1);

export default function App() {
  const realEnv = useMemo(checkEnvironment, []);
  const skipSetup = useSyncExternalStore(subscribeDebug, () => shouldSkipSetup());
  // Debug (localhost only): allow UI work in browsers without on-device AI.
  const env = skipSetup ? { ok: true } : realEnv;
  const [toast, setToast] = useState("");
  const [bypassUnsupported, setBypassUnsupported] = useState(false);
  const w = useWorkflow(setToast);
  const { stage, masked, analysis, error, fallingBack } = w;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const blockedNote = firebaseConfigured
    ? null
    : "Firebase is not configured. Copy .env.example to .env and fill in the VITE_* values.";
  const maxKb = budgets.upload.maxBytes / 1024;
  const pdfMb = budgets.upload.pdf.maxBytes / 1024 / 1024;
  const imageMb = budgets.upload.image.maxBytes / 1024 / 1024;
  const maskedKb = masked ? kbOf(masked.maskedText) : null;

  /** Leaving mid-analysis erases the originals held in this tab, so ask first. */
  const guarded = (go: () => void) => () => {
    const inProgress = stage === "review" || stage === "analyzing" || stage === "result";
    if (
      inProgress &&
      !window.confirm("Leave this analysis? The originals in this tab will be erased.")
    )
      return;
    go();
  };

  const downloadReport = (report: Report) =>
    downloadMarkdown(reportFileName(report), buildReport(report));

  const entryReport = (e: HistoryEntry) => reportOf(e, typeLabel(e.contractType));

  function downloadAll() {
    const day = new Date().toLocaleDateString("en-CA");
    downloadFile(
      `nda-reports_${day}.zip`,
      buildReportsZip(w.history.map(entryReport)),
      "application/zip",
    );
  }

  const rail =
    stage === "home" ? null : (
      <Rail
        stage={stage}
        fallingBack={analysis?.source === "on-device" || fallingBack}
        source={analysis?.source ?? null}
        maskedKb={maskedKb}
        receipt={w.receipt}
        privacyMode={w.privacyMode}
      />
    );

  return (
    <>
      <Header stage={stage} onHome={guarded(w.goHome)} onNew={guarded(w.reset)} />
      <div className={`app${stage === "home" ? " solo" : ""}`}>
        {rail}
        <main tabIndex={-1}>
          {!env.ok && !bypassUnsupported ? (
            <Unsupported
              reason={env.reason ?? "On-device AI is not available."}
              onContinueStrict={() => {
                setBypassUnsupported(true);
                w.bypassSetup();
              }}
            />
          ) : (
            <>
              {error && (
                <Callout kind="err" title={error.title} onClose={w.dismissError}>
                  {error.hint}
                </Callout>
              )}
              {stage === "setup" && (
                <Setup
                  blockedNote={blockedNote}
                  downloading={w.downloading}
                  onStart={w.startModel}
                  onContinueStrict={w.bypassSetup}
                />
              )}
              {stage === "home" && (
                <Home
                  entries={w.history}
                  usage={historyUsage(w.history)}
                  onNew={w.reset}
                  onRemove={w.removeEntry}
                  onClear={w.clearHistory}
                  onDownload={(e) => downloadReport(entryReport(e))}
                  onDownloadAll={downloadAll}
                />
              )}
              {stage === "upload" && (
                <Upload
                  maxKb={maxKb}
                  pdfMb={pdfMb}
                  pdfPages={budgets.upload.pdf.maxPages}
                  imageMb={imageMb}
                  contractType={w.contractType}
                  perspective={w.perspective}
                  privacyMode={w.privacyMode}
                  deviceReady={w.deviceReady}
                  ambiguousGate={w.ambiguousGate}
                  onProceedAmbiguous={w.proceedAmbiguous}
                  onDismissAmbiguous={w.dismissAmbiguous}
                  onContractType={w.setContractType}
                  onPerspective={w.setPerspective}
                  onPrivacyMode={w.setPrivacyMode}
                  onFile={w.onFile}
                  onSample={() => void w.processSample(SAMPLE_NDA)}
                />
              )}
              {stage === "masking" && (
                <Masking
                  done={w.maskProgress.done}
                  total={w.maskProgress.total}
                  note={w.note}
                  onCancel={w.reset}
                />
              )}
              {stage === "review" && masked && (
                <Review
                  masked={masked}
                  kb={maskedKb ?? "0"}
                  onChange={w.setMasked}
                  onSend={w.runAnalysis}
                  onCancel={w.reset}
                />
              )}
              {stage === "analyzing" && (
                <Analyzing
                  fallback={fallingBack}
                  done={w.fallbackProgress.done}
                  total={w.fallbackProgress.total}
                  receipt={w.receipt}
                />
              )}
              {stage === "result" && analysis && masked && (
                <Result
                  analysis={analysis}
                  masked={masked}
                  scrClauses={w.scrClauses}
                  receipt={w.receipt}
                  privacyMode={w.privacyMode}
                  perspective={w.perspective}
                  cloudPending={w.cloudPending}
                  onRetry={w.runAnalysis}
                  onReset={w.reset}
                  onDownload={downloadReport}
                  meta={w.current}
                />
              )}
            </>
          )}
        </main>
        <div className={`toast ${toast ? "on" : ""}`} role="status">
          {toast}
        </div>
        <DebugPanel />
      </div>
    </>
  );
}
