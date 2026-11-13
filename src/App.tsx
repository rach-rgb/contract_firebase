import { useMemo, useRef, useState } from "react";
import { budgets } from "./lib/config";
import { checkEnvironment } from "./lib/env";
import { firebaseConfigured, fallbackModel, maskModel } from "./lib/firebase";
import { maskText, restore, type MaskResult } from "./lib/mask";
import { analyze, type Analysis } from "./lib/analyze";
import { extractPdfText } from "./lib/pdf";

type Stage = "setup" | "upload" | "masking" | "review" | "analyzing" | "result";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function App() {
  const env = useMemo(checkEnvironment, []);
  const [stage, setStage] = useState<Stage>("setup");
  const [downloading, setDownloading] = useState<number | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [masked, setMasked] = useState<MaskResult | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [cloudFailed, setCloudFailed] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const blocked = !env.ok || !firebaseConfigured;
  const blockReason = !env.ok
    ? env.reason
    : "Firebase is not configured. Copy .env.example to .env and fill in the VITE_* values.";

  async function startModel() {
    setError("");
    setDownloading(0);
    try {
      await maskModel.initializeDeviceModel((p) => setDownloading(p));
      await fallbackModel.initializeDeviceModel();
      setStage("upload");
    } catch (e) {
      setError(`Could not prepare the on-device model: ${errMsg(e)}`);
    } finally {
      setDownloading(null);
    }
  }

  function reset() {
    // Drop raw text, mapping and results from memory.
    setMasked(null);
    setAnalysis(null);
    setCloudFailed(false);
    setError("");
    setProgress("");
    if (fileRef.current) fileRef.current.value = "";
    setStage("upload");
  }

  const readTextFile = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read the file."));
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.readAsText(file, "UTF-8");
    });

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError("");
    const name = file.name.toLowerCase();
    const isPdf = name.endsWith(".pdf");
    if (!isPdf && !name.endsWith(".txt"))
      return setError("Only .txt and .pdf files are supported.");
    const maxBytes = isPdf ? budgets.upload.pdf.maxBytes : budgets.upload.maxBytes;
    if (file.size > maxBytes)
      return setError(`File is too large (max ${Math.round(maxBytes / 1024)} KB).`);

    setStage("masking");
    setProgress("Reading the file…");
    let raw: string;
    try {
      if (isPdf) {
        raw = (await extractPdfText(file, setProgress)).text;
        if (raw.length > budgets.upload.pdf.maxChars)
          throw new Error(
            `The document has too much text (max ${budgets.upload.pdf.maxChars} characters).`,
          );
      } else {
        raw = await readTextFile(file);
      }
    } catch (e) {
      setError(`Could not read the file: ${errMsg(e)}`);
      setStage("upload");
      return;
    }
    if (!raw.trim()) {
      setError("No text could be found in the file.");
      setStage("upload");
      return;
    }
    try {
      const result = await maskText(raw, (d, t) =>
        setProgress(`Masking on this device… ${d}/${t}`),
      );
      setMasked(result);
      setStage("review");
    } catch (e) {
      setError(`Masking failed, nothing was sent anywhere: ${errMsg(e)}`);
      setStage("upload");
    }
  }

  async function runAnalysis() {
    if (!masked) return;
    setStage("analyzing");
    setError("");
    setProgress("Analyzing masked text with cloud Gemini…");
    try {
      const res = await analyze(
        masked.maskedText,
        () => setCloudFailed(true),
        (d, t) => setProgress(`Cloud analysis failed. Running quick on-device analysis… ${d}/${t}`),
      );
      setAnalysis(res);
      setStage("result");
    } catch (e) {
      setError(`Analysis failed: ${errMsg(e)}`);
      setStage("review");
    }
  }

  const show = (t?: string) => (t && masked ? restore(t, masked.map) : t);

  return (
    <main>
      <header>
        <h1>NDA Analyzer</h1>
        <p className="sub">
          Sensitive details are masked on your device. Only the masked text is sent for analysis.
        </p>
      </header>

      {blocked && <div className="banner warn">{blockReason}</div>}
      {error && <div className="banner err">{error}</div>}

      {stage === "setup" && (
        <section>
          <h2>1. Prepare the on-device model</h2>
          <p>
            The first run downloads Chrome's built-in Gemini Nano model (may take a few minutes).
          </p>
          <button disabled={blocked || downloading !== null} onClick={startModel}>
            {downloading !== null ? `Downloading… ${Math.round(downloading * 100)}%` : "Start"}
          </button>
          {downloading !== null && (
            <div className="bar">
              <div style={{ width: `${downloading * 100}%` }} />
            </div>
          )}
        </section>
      )}

      {stage === "upload" && (
        <section>
          <h2>2. Upload an NDA</h2>
          <p>
            A UTF-8 .txt file (up to {budgets.upload.maxBytes / 1024} KB) or a PDF (up to{" "}
            {budgets.upload.pdf.maxBytes / 1024 / 1024} MB, {budgets.upload.pdf.maxPages} pages).
            Scanned pages are read with on-device OCR (English). Everything is processed in your
            browser only.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,text/plain,.pdf,application/pdf"
            disabled={blocked}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </section>
      )}

      {(stage === "masking" || stage === "analyzing") && (
        <section>
          <p className="busy">{progress || "Working…"}</p>
        </section>
      )}

      {stage === "review" && masked && (
        <section>
          <h2>3. Review the masked text</h2>
          <p>{masked.map.size} item(s) masked. Only this text will be sent to the cloud.</p>
          <pre className="doc">{masked.maskedText}</pre>
          <div className="row">
            <button onClick={runAnalysis}>Request analysis</button>
            <button className="ghost" onClick={reset}>
              Cancel
            </button>
          </div>
        </section>
      )}

      {stage === "result" && analysis && (
        <section>
          <h2>
            Analysis{" "}
            {analysis.source === "on-device" && (
              <span className="badge">Quick analysis (on-device)</span>
            )}
          </h2>
          {cloudFailed && analysis.source === "on-device" && (
            <p className="note">
              Cloud analysis was unavailable, so a simplified on-device analysis is shown.
            </p>
          )}
          <h3>Summary</h3>
          <p>{show(analysis.summary)}</p>
          <h3>Risks</h3>
          {analysis.risks.length === 0 && <p>No risks identified.</p>}
          <ul className="risks">
            {analysis.risks.map((r, i) => (
              <li key={i} className={r.severity.toLowerCase()}>
                <strong>{r.severity}</strong>
                {r.clauseRef && <em> · {show(r.clauseRef)}</em>}
                <div>{show(r.issue)}</div>
                {r.suggestion && <div className="sugg">Suggestion: {show(r.suggestion)}</div>}
              </li>
            ))}
          </ul>
          <button onClick={reset}>Analyze another</button>
        </section>
      )}
    </main>
  );
}
