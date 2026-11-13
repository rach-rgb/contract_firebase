import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { budgets } from "@/infra/config";
import { shouldSkipSetup, subscribeDebug } from "@/infra/debug";
import { DebugPanel } from "@/infra/debug/DebugPanel";
import { checkEnvironment } from "@/features/setup/env";
import { firebaseConfigured } from "@/infra/firebase";
import { SAMPLE_NDA } from "@/features/upload/sample";
import { useWorkflow } from "./useWorkflow";
import { Rail } from "@/components/Rail";
import { Callout } from "@/components/Callout";
import { Setup } from "@/features/setup/Setup";
import { Unsupported } from "@/features/setup/Unsupported";
import { Upload } from "@/features/upload/Upload";
import { Masking } from "@/features/masking/Masking";
import { Analyzing } from "@/features/analysis/Analyzing";
import { Review } from "@/features/masking/Review";
import { Result } from "@/features/analysis/Result";

const kbOf = (text: string) => (new Blob([text]).size / 1024).toFixed(1);

export default function App() {
  const realEnv = useMemo(checkEnvironment, []);
  const skipSetup = useSyncExternalStore(subscribeDebug, () => shouldSkipSetup());
  // Debug (localhost only): allow UI work in browsers without on-device AI.
  const env = skipSetup ? { ok: true } : realEnv;
  const [toast, setToast] = useState("");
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
  const maskedKb = masked ? kbOf(masked.maskedText) : null;

  async function copySummary(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setToast("Summary copied");
    } catch {
      setToast("Could not copy");
    }
  }

  const rail = (
    <Rail
      stage={stage}
      fallingBack={fallingBack}
      source={analysis?.source ?? null}
      maskedKb={maskedKb}
    />
  );

  return (
    <div className="app">
      {rail}
      <main tabIndex={-1}>
        {!env.ok ? (
          <Unsupported reason={env.reason ?? "On-device AI is not available."} />
        ) : (
          <>
            {error && (
              <Callout kind="err" title={error.title}>
                {error.hint}
              </Callout>
            )}
            {stage === "setup" && (
              <Setup blockedNote={blockedNote} downloading={w.downloading} onStart={w.startModel} />
            )}
            {stage === "upload" && (
              <Upload
                maxKb={maxKb}
                pdfMb={pdfMb}
                pdfPages={budgets.upload.pdf.maxPages}
                onFile={w.onFile}
                onSample={() => void w.processText(SAMPLE_NDA)}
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
                onSend={w.runAnalysis}
                onCancel={w.reset}
              />
            )}
            {stage === "analyzing" && (
              <Analyzing
                fallback={fallingBack}
                done={w.fallbackProgress.done}
                total={w.fallbackProgress.total}
              />
            )}
            {stage === "result" && analysis && masked && (
              <Result
                analysis={analysis}
                masked={masked}
                onRetry={w.runAnalysis}
                onReset={w.reset}
                onCopy={copySummary}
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
  );
}
