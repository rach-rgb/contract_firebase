import { useRef, useState } from "react";
import { shouldSkipSetup } from "@/infra/debug";
import { contractTypes } from "@/infra/config";
import { loadHistory, saveHistory } from "@/infra/historyStore";
import { addEntry, buildEntry } from "@/core/history";
import { initModel } from "@/infra/modelCalls";
import { askDeviceModel, classifyModel, maskModel } from "@/infra/firebase";
import { classifyClauseByKeywords, isLikelyNda, splitClauses } from "@/core/clauses";
import type { PrivacyMode, PrivacyReceipt } from "@/core/gatekeeper";
import { maskText } from "@/features/masking/mask";
import { runHybridAgent, type Perspective } from "@/features/analysis/agent";
import { readUpload } from "@/features/upload/readFile";
import { validateFile } from "@/features/upload/validateFile";
import type { Stage } from "@/components/Rail";
import type { Analysis, HistoryEntry, MaskResult } from "@/core/types";

export interface Progress {
  done: number;
  total: number;
}

export interface ErrorInfo {
  title: string;
  hint?: string;
}

const SAMPLE_NAME = "Sample NDA";
const NO_PROGRESS: Progress = { done: 0, total: 0 };
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * The whole upload -> mask -> review -> analyze flow. Raw text and the placeholder mapping live
 * only in this hook's state (browser memory); `reset` drops them.
 */
export function useWorkflow(notify: (message: string) => void) {
  const [stage, setStage] = useState<Stage>("setup");
  const [contractType, setContractType] = useState(contractTypes.default);
  const [perspective, setPerspective] = useState<Perspective>("MUTUAL");
  const [privacyMode, setPrivacyMode] = useState<PrivacyMode>("standard");
  const [deviceReady, setDeviceReady] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const [downloading, setDownloading] = useState<number | null>(null);
  const [maskProgress, setMaskProgress] = useState<Progress>(NO_PROGRESS);
  const [fallbackProgress, setFallbackProgress] = useState<Progress>(NO_PROGRESS);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [masked, setMasked] = useState<MaskResult | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [receipt, setReceipt] = useState<PrivacyReceipt | null>(null);
  const [fallingBack, setFallingBack] = useState(false);
  const [note, setNote] = useState(""); // status line while reading a file (PDF pages, OCR)
  // Bumped on cancel/reset so late results from an abandoned run are ignored.
  const run = useRef(0);
  // Raw text in browser memory only for clause splitting and canary checks; cleared on leave.
  const rawTextRef = useRef("");
  // The file name and an id for this analysis, used only to label its history entry.
  const source = useRef({ name: SAMPLE_NAME, id: "" });

  const effectivePrivacyMode: PrivacyMode = deviceReady ? privacyMode : "strict";

  async function startModel() {
    setError(null);
    if (shouldSkipSetup()) {
      // Debug (localhost only): skip the on-device model download.
      setDeviceReady(false);
      setPrivacyMode("strict");
      setStage("home");
      return;
    }
    setDownloading(0);
    try {
      await initModel("mask model", maskModel, (p) => setDownloading(p));
      await initModel("classify model", classifyModel);
      await initModel("ask_device model", askDeviceModel);
      setDeviceReady(true);
      setDownloading(1);
      notify("Model ready");
      setTimeout(() => setStage("home"), 600);
    } catch (e) {
      setDeviceReady(false);
      setDownloading(null);
      setError({ title: "Could not prepare the on-device model.", hint: errMsg(e) });
    }
  }

  /** Allow continuing without on-device Nano by enforcing Strict (SCR-only) mode. */
  function bypassSetup() {
    setDeviceReady(false);
    setPrivacyMode("strict");
    setError(null);
    setStage("home");
  }

  /** Drop raw text, mapping and results from memory, then open the given screen. */
  function leave(next: "home" | "upload") {
    run.current++;
    rawTextRef.current = "";
    setMasked(null);
    setAnalysis(null);
    setReceipt(null);
    setFallingBack(false);
    setError(null);
    setStage(next);
  }
  const reset = () => leave("upload");
  const goHome = () => leave("home");

  async function processText(raw: string, id = ++run.current) {
    if (!raw.trim()) {
      setError({
        title: "No text could be found in the file.",
        hint: "Choose a file with text in it.",
      });
      setStage("upload");
      return;
    }
    if (!isLikelyNda(raw)) {
      setError({
        title: "This doesn’t look like an NDA.",
        hint: "Check that the file is a non-disclosure or confidentiality agreement.",
      });
      setStage("upload");
      return;
    }
    rawTextRef.current = raw;
    source.current.id = crypto.randomUUID().slice(0, 8);
    setError(null);
    setNote("");
    setMaskProgress(NO_PROGRESS);
    setStage("masking");
    try {
      const result = await maskText(
        raw,
        (done, total) => {
          if (id === run.current) setMaskProgress({ done, total });
        },
        !deviceReady,
      );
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
    source.current.name = file.name;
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
      const rawClauseList = splitClauses(rawTextRef.current || masked.maskedText);
      const maskedClauseList = splitClauses(masked.maskedText);
      const rawClauses = new Map(rawClauseList.map((c) => [c.clauseId, c.text]));
      const maskedClauses = new Map(maskedClauseList.map((c) => [c.clauseId, c.text]));
      const scrClauses = rawClauseList.map((c) => classifyClauseByKeywords(c));

      const res = await runHybridAgent({
        scrClauses,
        maskedClauses,
        rawClauses,
        knownSecrets: masked.map.values(),
        mode: effectivePrivacyMode,
        perspective,
        deviceReady,
      });
      if (id !== run.current) return;
      setAnalysis(res.analysis);
      setReceipt(res.receipt);
      const entry = buildEntry(res.analysis, masked, {
        id: source.current.id,
        fileName: source.current.name,
        contractType,
        date: new Date().toLocaleDateString("en-CA"),
      });
      setHistory(saveHistory(addEntry(history, entry)));
      setStage("result");
    } catch (e) {
      if (id !== run.current) return;
      setError({ title: "Analysis failed.", hint: errMsg(e) });
      setStage("review");
    }
  }

  const processSample = (text: string) => {
    source.current.name = SAMPLE_NAME;
    return processText(text);
  };

  const removeEntry = (id: string) => setHistory(saveHistory(history.filter((e) => e.id !== id)));
  const clearHistory = () => setHistory(saveHistory([]));

  return {
    stage,
    contractType,
    setContractType,
    perspective,
    setPerspective,
    privacyMode: effectivePrivacyMode,
    setPrivacyMode,
    deviceReady,
    history,
    removeEntry,
    clearHistory,
    goHome,
    setMasked,
    processSample,
    downloading,
    maskProgress,
    fallbackProgress,
    error,
    masked,
    analysis,
    receipt,
    fallingBack,
    note,
    startModel,
    bypassSetup,
    reset,
    processText,
    onFile,
    runAnalysis,
  };
}
