import { useReducer, useRef, useState, useSyncExternalStore } from "react";
import { shouldSimulateDeviceReady, subscribeDebug } from "@/infra/debug";
import { loadHistory, saveHistory } from "@/infra/historyStore";
import { addEntry, buildEntry } from "@/core/historyEntry";
import { assessContractDocument } from "@/core/contractGate";
import { splitClauses, splitLongClauses, type Clause, type ScrClause } from "@/core/clauses";
import { createCanary, type PrivacyMode } from "@/core/gatekeeper";
import { isMostlyLatin } from "@/core/language";
import { buildKeywordScr } from "@/core/missingProtections";
import { getContractPack } from "@/core/packs";
import { detectInjections, injectionNotice } from "@/core/recognize/flags";
import { cleanInvisible } from "@/core/recognize/invisible";
import { maskText } from "@/features/masking/mask";
import { buildScrFallbackAnalysis, runHybridAgent } from "@/features/analysis/agent";
import { DEFAULT_CONTRACT_TYPE, DEFAULT_PERSPECTIVE, type Perspective } from "@/core/enums";
import { classifyLowConfidenceClauses } from "@/features/analysis/classify";
import {
  buildAgentClauseMaps,
  maskClauseTexts,
  maskScrHeadings,
  sameParts,
} from "@/features/analysis/prepareAnalysis";
import { readUpload } from "@/features/upload/readFile";
import { validateFile } from "@/features/upload/validateFile";
import type { HistoryEntry, MaskResult } from "@/core/types";
import { useModelSetup } from "./useModelSetup";
import { flowReducer, initialFlow, type FlowAction } from "./workflowReducer";

const SAMPLE_NAME = "Sample NDA";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * The whole upload -> mask -> review -> analyze flow. Raw text and the placeholder mapping live
 * only in this hook's state (browser memory); `reset` drops them.
 */
export function useWorkflow(notify: (message: string) => void) {
  const [flow, dispatch] = useReducer(flowReducer, initialFlow);
  const [contractType, setContractType] = useState(DEFAULT_CONTRACT_TYPE);
  const [perspective, setPerspective] = useState<Perspective>(DEFAULT_PERSPECTIVE);
  const [privacyMode, setPrivacyMode] = useState<PrivacyMode>("standard");
  const [deviceReady, setDeviceReady] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  // Bumped on cancel/reset so late results from an abandoned run are ignored.
  const run = useRef(0);
  // Raw-text-derived data stays in refs (browser memory only); `leave` drops it.
  // Raw clauses split at headings once. Long ones are cut into parts only once the mask is known,
  // so a cut never splits a masked value.
  const rawClausesRef = useRef<Clause[]>([]);
  // Raw text held only while the user decides on an ambiguous NDA gate.
  const pendingAmbiguousRawRef = useRef<string | null>(null);
  // The parts Nano classified, and its result. Used only if the reviewed mask cuts the same parts.
  const classifiedRef = useRef<{ parts: Clause[]; scr: Promise<ScrClause[]> } | null>(null);
  // The file name and an id for this analysis, used only to label its history entry.
  const source = useRef({ name: SAMPLE_NAME, id: "" });

  const simulatedReady = useSyncExternalStore(subscribeDebug, () => shouldSimulateDeviceReady());
  const effectiveDeviceReady = deviceReady || simulatedReady;
  const effectivePrivacyMode: PrivacyMode = effectiveDeviceReady ? privacyMode : "strict";

  const isCurrent = (id: number) => id === run.current;
  /** Dispatch only while run `id` is still the current one. */
  const send = (id: number, action: FlowAction) => {
    if (isCurrent(id)) dispatch(action);
  };

  const model = useModelSetup({
    notify,
    onReady: (ready) => {
      setDeviceReady(ready);
      if (!ready) setPrivacyMode("strict");
      dispatch({ type: "stage", stage: "home" });
    },
    onError: (error) => {
      setDeviceReady(false);
      dispatch({ type: "invalid", error });
    },
  });

  const startModel = () => {
    dispatch({ type: "clearError" });
    return model.startModel();
  };

  /** Allow continuing without on-device Nano by enforcing Strict (SCR-only) mode. */
  function bypassSetup() {
    setDeviceReady(false);
    setPrivacyMode("strict");
    dispatch({ type: "clearError" });
    dispatch({ type: "stage", stage: "home" });
  }

  function dropRawRefs() {
    rawClausesRef.current = [];
    pendingAmbiguousRawRef.current = null;
    classifiedRef.current = null;
  }

  /** Drop raw text, mapping and results from memory, then open the given screen. */
  function leave(next: "home" | "upload") {
    run.current++;
    dropRawRefs();
    dispatch({ type: "leave", next });
  }
  const reset = () => leave("upload");
  const goHome = () => leave("home");

  async function processText(uploaded: string, id = ++run.current, opts?: { skipGate?: boolean }) {
    pendingAmbiguousRawRef.current = null;
    dispatch({ type: "ambiguousClear" });
    // Stop before any model sees the text. Runs on the text as uploaded so hidden characters
    // are caught too.
    const flags = detectInjections(splitClauses(uploaded));
    if (flags.length) {
      dispatch({ type: "fail", stage: "upload", error: injectionNotice(flags) });
      return;
    }
    // Everything after this point (gate, masking, Gatekeeper) works on visible text only.
    const raw = cleanInvisible(uploaded);
    if (!raw.trim()) {
      dispatch({
        type: "fail",
        stage: "upload",
        error: {
          title: "No text could be found in the file.",
          hint: "Choose a file with text in it.",
        },
      });
      return;
    }
    // English only: the on-device model could not reliably hide names written in other scripts.
    if (!isMostlyLatin(raw)) {
      dispatch({
        type: "fail",
        stage: "upload",
        error: {
          title: "Only contracts in English can be checked.",
          hint: "Most of this document isn’t in English. Choose an English version. Nothing was sent anywhere.",
        },
      });
      return;
    }
    const rawClauseList = splitClauses(raw);
    if (!opts?.skipGate) {
      const gate = assessContractDocument(raw, rawClauseList.length, contractType);
      if (gate.status === "block") {
        const { title, hint } = getContractPack(contractType).gateError;
        dispatch({
          type: "fail",
          stage: "upload",
          error: { title, hint },
        });
        return;
      }
      if (gate.status === "ambiguous") {
        pendingAmbiguousRawRef.current = raw;
        dispatch({ type: "ambiguous", gate });
        return;
      }
    }
    rawClausesRef.current = rawClauseList;
    source.current.id = crypto.randomUUID().slice(0, 8);
    dispatch({ type: "maskStart" });
    try {
      const result = await maskText(raw, {
        onProgress: (done, total) => send(id, { type: "maskProgress", progress: { done, total } }),
        skipModel: !effectiveDeviceReady,
        isCancelled: () => !isCurrent(id),
      });
      if (!isCurrent(id)) return;
      const parts = splitLongClauses(rawClauseList, result.map.values());
      classifiedRef.current = {
        parts,
        scr: classifyLowConfidenceClauses(
          buildKeywordScr(parts, contractType),
          maskClauseTexts(parts, result.map),
          effectiveDeviceReady,
          undefined,
          contractType,
        ),
      };
      send(id, { type: "maskDone", masked: result });
    } catch (e) {
      send(id, {
        type: "fail",
        stage: "upload",
        error: {
          title: "Hiding sensitive info failed. Nothing was sent anywhere.",
          hint: errMsg(e),
        },
      });
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    dispatch({ type: "clearError" });
    const check = validateFile(file);
    if (!check.ok)
      return dispatch({ type: "invalid", error: { title: check.title, hint: check.hint } });

    const id = ++run.current;
    source.current.name = file.name;
    dispatch({ type: "readStart", note: "Reading the file…" });
    let raw: string;
    try {
      raw = await readUpload(file, check.kind, (note) => send(id, { type: "note", note }));
    } catch (e) {
      send(id, {
        type: "fail",
        stage: "upload",
        error: { title: "Could not read the file.", hint: errMsg(e) },
      });
      return;
    }
    if (!isCurrent(id)) return;
    await processText(raw, id);
  }

  async function runAnalysis() {
    const masked = flow.masked;
    if (!masked) return;
    const id = ++run.current;
    dispatch({ type: "analyzeStart" });
    try {
      const headed =
        rawClausesRef.current.length > 0 ? rawClausesRef.current : splitClauses(masked.maskedText);
      // Cut again with the reviewed mask: a value the user masked in Review must not be split.
      const rawClauseList = splitLongClauses(headed, masked.map.values());
      const canary = createCanary();
      const { rawClauses, maskedClauses } = buildAgentClauseMaps(rawClauseList, masked.map, canary);
      const classified = classifiedRef.current;
      const baseScr =
        classified && sameParts(classified.parts, rawClauseList)
          ? await classified.scr
          : buildKeywordScr(rawClauseList, contractType);
      if (!isCurrent(id)) return;
      const scrClauses = maskScrHeadings(baseScr, masked.map);

      // Progressive result: show on-device SCR findings immediately while cloud review runs.
      send(id, {
        type: "scrReady",
        scrClauses,
        analysis: buildScrFallbackAnalysis(scrClauses, perspective, undefined, contractType),
      });

      const res = await runHybridAgent({
        scrClauses,
        maskedClauses,
        rawClauses,
        knownSecrets: masked.map.values(),
        canary,
        contractType,
        mode: effectivePrivacyMode,
        perspective,
        deviceReady: effectiveDeviceReady,
        onReceipt: (receipt) => send(id, { type: "receipt", receipt }),
      });
      if (!isCurrent(id)) return;
      const entry = buildEntry(res.analysis, masked, {
        id: source.current.id,
        fileName: source.current.name,
        contractType,
        date: new Date().toLocaleDateString("en-CA"),
      });
      setHistory((prev) => saveHistory(addEntry(prev, entry)));
      dispatch({ type: "analyzeDone", analysis: res.analysis, entry, receipt: res.receipt });
    } catch (e) {
      send(id, {
        type: "fail",
        stage: "review",
        error: { title: "Analysis failed.", hint: errMsg(e) },
      });
    }
  }

  const processSample = (text: string, name = SAMPLE_NAME) => {
    source.current.name = name;
    return processText(text);
  };

  function proceedAmbiguous() {
    const raw = pendingAmbiguousRawRef.current;
    if (!raw) return;
    pendingAmbiguousRawRef.current = null;
    dispatch({ type: "ambiguousClear" });
    void processText(raw, ++run.current, { skipGate: true });
  }

  function dismissAmbiguous() {
    pendingAmbiguousRawRef.current = null;
    dispatch({ type: "ambiguousClear" });
  }

  function selectContractType(next: string) {
    setContractType(next);
    dismissAmbiguous();
  }

  const dismissError = () => dispatch({ type: "clearError" });
  const setMasked = (masked: MaskResult) => dispatch({ type: "maskEdited", masked });
  const removeEntry = (id: string) =>
    setHistory((prev) => saveHistory(prev.filter((e) => e.id !== id)));
  const clearHistory = () => setHistory(saveHistory([]));

  return {
    ...flow,
    contractType,
    setContractType: selectContractType,
    perspective,
    setPerspective,
    privacyMode: effectivePrivacyMode,
    setPrivacyMode,
    deviceReady: effectiveDeviceReady,
    history,
    removeEntry,
    clearHistory,
    goHome,
    setMasked,
    processSample,
    downloading: model.downloading,
    proceedAmbiguous,
    dismissAmbiguous,
    dismissError,
    startModel,
    bypassSetup,
    reset,
    processText,
    onFile,
    runAnalysis,
  };
}
