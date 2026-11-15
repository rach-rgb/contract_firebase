import { useReducer, useRef, useState } from "react";
import { contractTypes } from "@/infra/config";
import { loadHistory, saveHistory } from "@/infra/historyStore";
import { addEntry, buildEntry } from "@/core/historyEntry";
import { detectInjections, injectionNotice } from "@/core/recognize/flags";
import { maskText } from "@/features/masking/mask";
import { analyze } from "@/features/analysis/analyze";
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
  const [contractType, setContractType] = useState(contractTypes.default);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  // Bumped on cancel/reset so late results from an abandoned run are ignored.
  const run = useRef(0);
  // The file name and an id for this analysis, used only to label its history entry.
  const source = useRef({ name: SAMPLE_NAME, id: "" });

  /** Dispatch only while run `id` is still the current one. */
  const send = (id: number, action: FlowAction) => {
    if (id === run.current) dispatch(action);
  };

  const model = useModelSetup({
    notify,
    onReady: () => dispatch({ type: "stage", stage: "home" }),
    onError: (error) => dispatch({ type: "invalid", error }),
  });

  const startModel = () => {
    dispatch({ type: "clearError" });
    return model.startModel();
  };

  /** Drop raw text, mapping and results from memory, then open the given screen. */
  function leave(next: "home" | "upload") {
    run.current++;
    dispatch({ type: "leave", next });
  }
  const reset = () => leave("upload");
  const goHome = () => leave("home");

  async function processText(raw: string, id = ++run.current) {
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
    // Stop before any model sees the text.
    const flags = detectInjections(raw);
    if (flags.length) {
      dispatch({ type: "fail", stage: "upload", error: injectionNotice(flags) });
      return;
    }
    source.current.id = crypto.randomUUID().slice(0, 8);
    dispatch({ type: "maskStart" });
    try {
      const result = await maskText(raw, (done, total) =>
        send(id, { type: "maskProgress", progress: { done, total } }),
      );
      send(id, { type: "maskDone", masked: result });
    } catch (e) {
      send(id, {
        type: "fail",
        stage: "upload",
        error: { title: "Masking failed. Nothing was sent anywhere.", hint: errMsg(e) },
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
    if (id !== run.current) return;
    await processText(raw, id);
  }

  async function runAnalysis() {
    const masked = flow.masked;
    if (!masked) return;
    const id = ++run.current;
    dispatch({ type: "analyzeStart" });
    try {
      const res = await analyze(
        masked.maskedText,
        () => send(id, { type: "fallingBack" }),
        (done, total) => send(id, { type: "fallbackProgress", progress: { done, total } }),
      );
      if (id !== run.current) return;
      const entry = buildEntry(res, masked, {
        id: source.current.id,
        fileName: source.current.name,
        contractType,
        date: new Date().toLocaleDateString("en-CA"),
      });
      setHistory(saveHistory(addEntry(history, entry)));
      dispatch({ type: "analyzeDone", analysis: res, entry });
    } catch (e) {
      send(id, {
        type: "fail",
        stage: "review",
        error: { title: "Analysis failed.", hint: errMsg(e) },
      });
    }
  }

  const processSample = (text: string) => {
    source.current.name = SAMPLE_NAME;
    return processText(text);
  };

  const setMasked = (masked: MaskResult) => dispatch({ type: "maskEdited", masked });
  const removeEntry = (id: string) => setHistory(saveHistory(history.filter((e) => e.id !== id)));
  const clearHistory = () => setHistory(saveHistory([]));

  return {
    ...flow,
    contractType,
    setContractType,
    history,
    removeEntry,
    clearHistory,
    goHome,
    setMasked,
    processSample,
    downloading: model.downloading,
    startModel,
    reset,
    processText,
    onFile,
    runAnalysis,
  };
}
