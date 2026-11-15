import { useRef, useState } from "react";
import { shouldSkipSetup } from "@/infra/debug";
import { contractTypes } from "@/infra/config";
import { loadHistory, saveHistory } from "@/infra/historyStore";
import { addEntry, buildEntry } from "@/core/history";
import { initModel } from "@/infra/modelCalls";
import { askDeviceModel, classifyModel, maskModel } from "@/infra/firebase";
import {
  applyMaskMap,
  assessNdaDocument,
  classifyClauseByKeywords,
  maskClauseHeading,
  splitClauses,
  type Clause,
  type NdaGateResult,
  type ScrClause,
} from "@/core/clauses";
import type { PrivacyMode, PrivacyReceipt } from "@/core/gatekeeper";
import { detectInjections, injectionNotice } from "@/core/recognize/flags";
import { maskText } from "@/features/masking/mask";
import {
  buildScrFallbackAnalysis,
  runHybridAgent,
  type Perspective,
} from "@/features/analysis/agent";
import { classifyLowConfidenceClauses } from "@/features/analysis/classify";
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
  const [scrClauses, setScrClauses] = useState<ScrClause[]>([]);
  const [ambiguousGate, setAmbiguousGate] = useState<NdaGateResult | null>(null);
  const [receipt, setReceipt] = useState<PrivacyReceipt | null>(null);
  const [cloudPending, setCloudPending] = useState(false);
  // The history entry of the analysis on screen: its title, date and type label the report file.
  const [current, setCurrent] = useState<HistoryEntry | null>(null);
  const [fallingBack, setFallingBack] = useState(false);
  const [note, setNote] = useState(""); // status line while reading a file (PDF pages, OCR)
  // Bumped on cancel/reset so late results from an abandoned run are ignored.
  const run = useRef(0);
  // Raw clauses split once in browser memory so clauseIds stay aligned with masked.map.
  const rawClausesRef = useRef<Clause[]>([]);
  // Temporary raw text held only while awaiting user confirmation on an ambiguous document gate.
  const pendingAmbiguousRawRef = useRef<string | null>(null);
  const classifyPromiseRef = useRef<Promise<ScrClause[]> | null>(null);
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
    rawClausesRef.current = [];
    pendingAmbiguousRawRef.current = null;
    classifyPromiseRef.current = null;
    setMasked(null);
    setAnalysis(null);
    setScrClauses([]);
    setAmbiguousGate(null);
    setReceipt(null);
    setCloudPending(false);
    setFallingBack(false);
    setError(null);
    setStage(next);
  }
  const reset = () => leave("upload");
  const goHome = () => leave("home");

  async function processText(raw: string, id = ++run.current, opts?: { skipGate?: boolean }) {
    pendingAmbiguousRawRef.current = null;
    setAmbiguousGate(null);
    if (!raw.trim()) {
      setError({
        title: "No text could be found in the file.",
        hint: "Choose a file with text in it.",
      });
      setStage("upload");
      return;
    }
    // Stop before any model sees the text.
    const flags = detectInjections(raw);
    if (flags.length) {
      setError(injectionNotice(flags));
      setStage("upload");
      return;
    }
    const rawClauseList = splitClauses(raw);
    if (!opts?.skipGate) {
      const gate = assessNdaDocument(raw, rawClauseList.length);
      if (gate.status === "block") {
        setError({
          title: "This doesn’t look like an NDA.",
          hint: "Check that the file is a non-disclosure or confidentiality agreement.",
        });
        setStage("upload");
        return;
      }
      if (gate.status === "ambiguous") {
        pendingAmbiguousRawRef.current = raw;
        setAmbiguousGate(gate);
        setError(null);
        setStage("upload");
        return;
      }
    }
    rawClausesRef.current = rawClauseList;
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
      const initialScr = rawClauseList.map((c) => classifyClauseByKeywords(c));
      const initialMasked = new Map(
        rawClauseList.map((c) => [c.clauseId, applyMaskMap(c.text, result.map)]),
      );
      classifyPromiseRef.current = classifyLowConfidenceClauses(
        initialScr,
        initialMasked,
        deviceReady,
      );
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
    setScrClauses([]);
    setReceipt(null);
    setFallingBack(false);
    setFallbackProgress(NO_PROGRESS);
    try {
      const rawClauseList =
        rawClausesRef.current.length > 0 ? rawClausesRef.current : splitClauses(masked.maskedText);
      const rawClauses = new Map(rawClauseList.map((c) => [c.clauseId, c.text]));
      const maskedClauses = new Map(
        rawClauseList.map((c) => [c.clauseId, applyMaskMap(c.text, masked.map)]),
      );
      const baseScr = classifyPromiseRef.current
        ? await classifyPromiseRef.current
        : rawClauseList.map((c) => classifyClauseByKeywords(c));
      if (id !== run.current) return;
      const nextScr = baseScr.map((c) => ({
        ...c,
        heading: maskClauseHeading(c.heading, masked.map),
      }));

      // Progressive result: show on-device SCR findings immediately while cloud review runs.
      setScrClauses(nextScr);
      setAnalysis(buildScrFallbackAnalysis(nextScr, perspective));
      setCloudPending(true);
      setStage("result");

      const res = await runHybridAgent({
        scrClauses: nextScr,
        maskedClauses,
        rawClauses,
        knownSecrets: masked.map.values(),
        mode: effectivePrivacyMode,
        perspective,
        deviceReady,
        onReceipt: (live) => {
          if (id === run.current) setReceipt(live);
        },
      });
      if (id !== run.current) return;
      setAnalysis(res.analysis);
      setReceipt(res.receipt);
      setCloudPending(false);
      const entry = buildEntry(res.analysis, masked, {
        id: source.current.id,
        fileName: source.current.name,
        contractType,
        date: new Date().toLocaleDateString("en-CA"),
      });
      setCurrent(entry);
      setHistory(saveHistory(addEntry(history, entry)));
    } catch (e) {
      if (id !== run.current) return;
      setCloudPending(false);
      setError({ title: "Analysis failed.", hint: errMsg(e) });
      setStage("review");
    }
  }

  const processSample = (text: string) => {
    source.current.name = SAMPLE_NAME;
    return processText(text);
  };

  function proceedAmbiguous() {
    const raw = pendingAmbiguousRawRef.current;
    if (!raw) return;
    pendingAmbiguousRawRef.current = null;
    setAmbiguousGate(null);
    void processText(raw, ++run.current, { skipGate: true });
  }

  function dismissAmbiguous() {
    pendingAmbiguousRawRef.current = null;
    setAmbiguousGate(null);
  }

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
    scrClauses,
    ambiguousGate,
    proceedAmbiguous,
    dismissAmbiguous,
    receipt,
    cloudPending,
    current,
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
