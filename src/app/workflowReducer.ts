import type { Stage } from "@/components/Rail";
import type { ScrClause } from "@/core/clauses";
import type { NdaGateResult } from "@/core/contractGate";
import type { PrivacyReceipt } from "@/core/gatekeeper";
import type { Analysis, HistoryEntry, MaskResult } from "@/core/types";

export interface Progress {
  done: number;
  total: number;
}

export interface ErrorInfo {
  title: string;
  hint?: string;
}

export interface FlowState {
  stage: Stage;
  error: ErrorInfo | null;
  /** Raw-text-derived data. Browser memory only; `leave` drops it. */
  masked: MaskResult | null;
  analysis: Analysis | null;
  /** The history entry of the analysis on screen: its title, date and type label the report file. */
  current: HistoryEntry | null;
  maskProgress: Progress;
  fallbackProgress: Progress;
  fallingBack: boolean;
  /** Status line while reading a file (PDF pages, OCR). */
  note: string;
  /** Masked SCR shown in "Clauses reviewed". Memory only; never saved to history. */
  scrClauses: ScrClause[];
  /** Set when the NDA gate is unsure; the raw text itself stays in a ref, not here. */
  ambiguousGate: NdaGateResult | null;
  /** Live Privacy Receipt of the current cloud review. */
  receipt: PrivacyReceipt | null;
  /** The on-device SCR result is on screen while the cloud review runs. */
  cloudPending: boolean;
}

export type FlowAction =
  | { type: "stage"; stage: Stage }
  | { type: "clearError" }
  | { type: "leave"; next: "home" | "upload" }
  | { type: "invalid"; error: ErrorInfo }
  | { type: "fail"; error: ErrorInfo; stage: Stage }
  | { type: "readStart"; note: string }
  | { type: "note"; note: string }
  | { type: "maskStart" }
  | { type: "maskProgress"; progress: Progress }
  | { type: "maskDone"; masked: MaskResult }
  | { type: "maskEdited"; masked: MaskResult }
  | { type: "analyzeStart" }
  | { type: "fallingBack" }
  | { type: "fallbackProgress"; progress: Progress }
  | { type: "analyzeDone"; analysis: Analysis; entry: HistoryEntry; receipt?: PrivacyReceipt }
  | { type: "ambiguous"; gate: NdaGateResult }
  | { type: "ambiguousClear" }
  | { type: "scrReady"; scrClauses: ScrClause[]; analysis: Analysis }
  | { type: "receipt"; receipt: PrivacyReceipt };

export const NO_PROGRESS: Progress = { done: 0, total: 0 };

export const initialFlow: FlowState = {
  stage: "setup",
  error: null,
  masked: null,
  analysis: null,
  current: null,
  maskProgress: NO_PROGRESS,
  fallbackProgress: NO_PROGRESS,
  fallingBack: false,
  note: "",
  scrClauses: [],
  ambiguousGate: null,
  receipt: null,
  cloudPending: false,
};

/** Every stage transition of the upload -> mask -> review -> analyze flow. */
export function flowReducer(state: FlowState, action: FlowAction): FlowState {
  switch (action.type) {
    case "stage":
      return { ...state, stage: action.stage };
    case "clearError":
      return { ...state, error: null };
    case "leave":
      return {
        ...state,
        stage: action.next,
        masked: null,
        analysis: null,
        fallingBack: false,
        error: null,
        scrClauses: [],
        ambiguousGate: null,
        receipt: null,
        cloudPending: false,
      };
    case "invalid":
      return { ...state, error: action.error };
    case "fail":
      return { ...state, stage: action.stage, error: action.error, cloudPending: false };
    case "readStart":
      return {
        ...state,
        stage: "masking",
        error: null,
        maskProgress: NO_PROGRESS,
        note: action.note,
      };
    case "note":
      return { ...state, note: action.note };
    case "maskStart":
      return {
        ...state,
        stage: "masking",
        error: null,
        maskProgress: NO_PROGRESS,
        note: "",
        ambiguousGate: null,
      };
    case "maskProgress":
      return { ...state, maskProgress: action.progress };
    case "maskDone":
      return { ...state, stage: "review", masked: action.masked };
    case "maskEdited":
      return { ...state, masked: action.masked };
    case "analyzeStart":
      return {
        ...state,
        stage: "analyzing",
        error: null,
        fallingBack: false,
        fallbackProgress: NO_PROGRESS,
        scrClauses: [],
        receipt: null,
        cloudPending: false,
      };
    case "fallingBack":
      return { ...state, fallingBack: true };
    case "fallbackProgress":
      return { ...state, fallbackProgress: action.progress };
    case "analyzeDone":
      return {
        ...state,
        stage: "result",
        analysis: action.analysis,
        current: action.entry,
        receipt: action.receipt ?? state.receipt,
        cloudPending: false,
      };
    case "ambiguous":
      return { ...state, stage: "upload", error: null, ambiguousGate: action.gate };
    case "ambiguousClear":
      return { ...state, ambiguousGate: null };
    case "scrReady":
      return {
        ...state,
        stage: "result",
        scrClauses: action.scrClauses,
        analysis: action.analysis,
        cloudPending: true,
      };
    case "receipt":
      return { ...state, receipt: action.receipt };
  }
}
