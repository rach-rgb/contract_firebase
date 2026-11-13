import { useEffect, useMemo, useRef, useState } from "react";
import { budgets } from "./lib/config";
import { checkEnvironment } from "./lib/env";
import { firebaseConfigured, fallbackModel, maskModel } from "./lib/firebase";
import { maskText, type MaskResult } from "./lib/mask";
import { analyze, type Analysis } from "./lib/analyze";
import { SAMPLE_NDA } from "./lib/sample";
import { Rail, type Stage } from "./components/Rail";
import { Analyzing, Callout, Masking, Setup, Unsupported, Upload } from "./components/Screens";
import { Review } from "./components/Review";
import { Result } from "./components/Result";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const kbOf = (text: string) => (new Blob([text]).size / 1024).toFixed(1);

interface Progress {
  done: number;
  total: number;
}

export default function App() {
  const env = useMemo(checkEnvironment, []);
  const [stage, setStage] = useState<Stage>("setup");
  const [downloading, setDownloading] = useState<number | null>(null);
  const [maskProgress, setMaskProgress] = useState<Progress>({ done: 0, total: 0 });
  const [fallbackProgress, setFallbackProgress] = useState<Progress>({ done: 0, total: 0 });
  const [error, setError] = useState<{ title: string; hint?: string } | null>(null);
  const [masked, setMasked] = useState<MaskResult | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [fallingBack, setFallingBack] = useState(false);
  const [toast, setToast] = useState("");
  // Bumped on cancel/reset so late results from an abandoned run are ignored.
  const run = useRef(0);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const blockedNote = firebaseConfigured
    ? null
    : "Firebase is not configured. Copy .env.example to .env and fill in the VITE_* values.";
  const maxKb = budgets.upload.maxBytes / 1024;
  const maskedKb = masked ? kbOf(masked.maskedText) : null;

  async function startModel() {
    setError(null);
    setDownloading(0);
    try {
      await maskModel.initializeDeviceModel((p) => setDownloading(p));
      await fallbackModel.initializeDeviceModel();
      setDownloading(1);
      setToast("Model ready");
      setTimeout(() => setStage("upload"), 600);
    } catch (e) {
      setDownloading(null);
      setError({ title: "Could not prepare the on-device model.", hint: errMsg(e) });
    }
  }

  function reset() {
    // Drop raw text, mapping and results from memory.
    run.current++;
    setMasked(null);
    setAnalysis(null);
    setFallingBack(false);
    setError(null);
    setStage("upload");
  }

  async function processText(raw: string) {
    if (!raw.trim())
      return setError({ title: "The file is empty.", hint: "Choose a file with text in it." });
    const id = ++run.current;
    setError(null);
    setMaskProgress({ done: 0, total: 0 });
    setStage("masking");
    try {
      const result = await maskText(raw, (done, total) => {
        if (id === run.current) setMaskProgress({ done, total });
      });
      if (id !== run.current) return;
      setMasked(result);
      setStage("review");
    } catch (e) {
      if (id !== run.current) return;
      setError({ title: "Masking failed. Nothing was sent anywhere.", hint: errMsg(e) });
      setStage("upload");
    }
  }

  function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!file.name.toLowerCase().endsWith(".txt"))
      return setError({
        title: `“${file.name}” isn’t a .txt file.`,
        hint: `Choose a UTF-8 .txt file up to ${maxKb} KB.`,
      });
    if (file.size > budgets.upload.maxBytes)
      return setError({
        title: `“${file.name}” is ${Math.round(file.size / 1024)} KB, over the ${maxKb} KB limit.`,
        hint: "Choose a smaller UTF-8 .txt file.",
      });
    const reader = new FileReader();
    reader.onerror = () => setError({ title: "Could not read the file." });
    reader.onload = () => void processText(String(reader.result ?? ""));
    reader.readAsText(file, "UTF-8");
  }

  async function runAnalysis() {
    if (!masked) return;
    const id = ++run.current;
    setStage("analyzing");
    setError(null);
    setFallingBack(false);
    setFallbackProgress({ done: 0, total: 0 });
    try {
      const res = await analyze(
        masked.maskedText,
        () => setFallingBack(true),
        (done, total) => setFallbackProgress({ done, total }),
      );
      if (id !== run.current) return;
      setAnalysis(res);
      setStage("result");
    } catch (e) {
      if (id !== run.current) return;
      setError({ title: "Analysis failed.", hint: errMsg(e) });
      setStage("review");
    }
  }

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
              <Setup blockedNote={blockedNote} downloading={downloading} onStart={startModel} />
            )}
            {stage === "upload" && (
              <Upload maxKb={maxKb} onFile={onFile} onSample={() => void processText(SAMPLE_NDA)} />
            )}
            {stage === "masking" && (
              <Masking done={maskProgress.done} total={maskProgress.total} onCancel={reset} />
            )}
            {stage === "review" && masked && (
              <Review masked={masked} kb={maskedKb ?? "0"} onSend={runAnalysis} onCancel={reset} />
            )}
            {stage === "analyzing" && (
              <Analyzing
                fallback={fallingBack}
                done={fallbackProgress.done}
                total={fallbackProgress.total}
              />
            )}
            {stage === "result" && analysis && masked && (
              <Result
                analysis={analysis}
                masked={masked}
                onRetry={runAnalysis}
                onReset={reset}
                onCopy={copySummary}
              />
            )}
          </>
        )}
      </main>
      <div className={`toast ${toast ? "on" : ""}`} role="status">
        {toast}
      </div>
    </div>
  );
}
