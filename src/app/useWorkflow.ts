import { useRef, useState } from "react";
import { shouldSkipSetup } from "@/infra/debug";
import { initModel } from "@/infra/modelCalls";
import { fallbackModel, maskModel } from "@/infra/firebase";
import { maskText } from "@/features/masking/mask";
import { analyze } from "@/features/analysis/analyze";
import { readUpload } from "@/features/upload/readFile";
import { validateFile } from "@/features/upload/validateFile";
import type { Stage } from "@/components/Rail";
import type { Analysis, MaskResult } from "@/core/types";

export interface Progress {
  done: number;
  total: number;
}

export interface ErrorInfo {
  title: string;
  hint?: string;
}

const NO_PROGRESS: Progress = { done: 0, total: 0 };
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * The whole upload -> mask -> review -> analyze flow. Raw text and the placeholder mapping live
 * only in this hook's state (browser memory); `reset` drops them.
 */
export function useWorkflow(notify: (message: string) => void) {
  const [stage, setStage] = useState<Stage>("setup");
  const [downloading, setDownloading] = useState<number | null>(null);
  const [maskProgress, setMaskProgress] = useState<Progress>(NO_PROGRESS);
  const [fallbackProgress, setFallbackProgress] = useState<Progress>(NO_PROGRESS);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [masked, setMasked] = useState<MaskResult | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [fallingBack, setFallingBack] = useState(false);
  const [note, setNote] = useState(""); // status line while reading a file (PDF pages, OCR)
  // Bumped on cancel/reset so late results from an abandoned run are ignored.
  const run = useRef(0);

  async function startModel() {
    setError(null);
    if (shouldSkipSetup()) {
      // Debug (localhost only): skip the on-device model download.
      setStage("upload");
      return;
    }
    setDownloading(0);
    try {
      await initModel("mask model", maskModel, (p) => setDownloading(p));
      await initModel("fallback model", fallbackModel);
      setDownloading(1);
      notify("Model ready");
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

  async function processText(raw: string, id = ++run.current) {
    if (!raw.trim()) {
      setError({
        title: "No text could be found in the file.",
        hint: "Choose a file with text in it.",
      });
      setStage("upload");
      return;
    }
    setError(null);
    setNote("");
    setMaskProgress(NO_PROGRESS);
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

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    const check = validateFile(file);
    if (!check.ok) return setError({ title: check.title, hint: check.hint });

    const id = ++run.current;
    setMaskProgress(NO_PROGRESS);
    setNote("Reading the file…");
    setStage("masking");
    let raw: string;
    try {
      raw = await readUpload(file, check.kind, (msg) => id === run.current && setNote(msg));
    } catch (e) {
      if (id !== run.current) return;
      setError({ title: "Could not read the file.", hint: errMsg(e) });
      setStage("upload");
      return;
    }
    if (id !== run.current) return;
    await processText(raw, id);
  }

  async function runAnalysis() {
    if (!masked) return;
    const id = ++run.current;
    setStage("analyzing");
    setError(null);
    setFallingBack(false);
    setFallbackProgress(NO_PROGRESS);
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

  return {
    stage,
    downloading,
    maskProgress,
    fallbackProgress,
    error,
    masked,
    analysis,
    fallingBack,
    note,
    startModel,
    reset,
    processText,
    onFile,
    runAnalysis,
  };
}
