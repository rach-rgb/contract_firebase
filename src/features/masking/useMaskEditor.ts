import { useRef, useState, type FormEvent, type MouseEvent } from "react";
import type { MaskResult } from "@/core/types";
import { typeLabel } from "@/core/labels";
import { addMask, removeMask, retypeMask, type EditOutcome } from "./editMask";

export type Tool = "mark" | "erase";
export type ViewMode = "masked" | "original";

export interface Status {
  text: string;
  error?: boolean;
  /** The state before the change, so it can be undone. */
  undo?: MaskResult;
}

export interface Pop {
  placeholder: string;
  left: number;
  top: number;
}

export const POP_WIDTH = 248;
const QUOTE_MAX = 28;
const POP_GAP = 6;
const quoteOf = (s: string) => `“${s.length > QUOTE_MAX ? `${s.slice(0, QUOTE_MAX)}…` : s}”`;

/** Mask-editing state and actions for the review screen: tool, status/undo, popover, typed text. */
export function useMaskEditor(
  masked: MaskResult,
  mode: ViewMode,
  onChange: (next: MaskResult) => void,
) {
  const [tool, setTool] = useState<Tool>("mark");
  const [status, setStatus] = useState<Status | null>(null);
  const [pop, setPop] = useState<Pop | null>(null);
  const [typed, setTyped] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  const doc = useRef<HTMLElement>(null);

  const closePop = () => setPop(null);

  const apply = (out: EditOutcome) => {
    if (!out.ok) return setStatus({ text: out.reason, error: true });
    setStatus({ text: `Masked ${quoteOf(out.text)} (${out.count}×)`, undo: masked });
    onChange(out.result);
  };

  const unmask = (placeholder: string) => {
    const original = masked.map.get(placeholder) ?? "";
    setPop(null);
    setStatus({ text: `Showing ${quoteOf(original)} again`, undo: masked });
    onChange(removeMask(masked, placeholder));
  };

  const retype = (placeholder: string, type: string) => {
    setStatus({ text: `Changed type to ${typeLabel(type)}`, undo: masked });
    setPop(null);
    onChange(retypeMask(masked, placeholder, type));
  };

  const undo = (previous: MaskResult) => {
    onChange(previous);
    setStatus({ text: "Undone" });
    setPop(null);
  };

  const onSelect = () => {
    if (tool !== "mark" || mode !== "masked") return;
    const sel = window.getSelection();
    const root = doc.current;
    if (!sel || sel.isCollapsed || !root) return;
    if (!root.contains(sel.anchorNode) || !root.contains(sel.focusNode)) return;
    const text = sel.toString();
    sel.removeAllRanges();
    apply(addMask(masked, text));
  };

  const onToken = (e: MouseEvent<HTMLButtonElement>, placeholder: string) => {
    if (tool === "erase") return unmask(placeholder);
    const box = wrap.current?.getBoundingClientRect();
    const r = e.currentTarget.getBoundingClientRect();
    if (!box) return;
    setPop({
      placeholder,
      left: Math.max(0, Math.min(r.left - box.left, box.width - POP_WIDTH)),
      top: r.bottom - box.top + POP_GAP,
    });
  };

  const onTyped = (e: FormEvent) => {
    e.preventDefault();
    if (!typed.trim()) return;
    const out = addMask(masked, typed);
    apply(out);
    if (out.ok) setTyped("");
  };

  return {
    tool,
    setTool,
    status,
    pop,
    closePop,
    typed,
    setTyped,
    wrap,
    doc,
    unmask,
    retype,
    undo,
    onSelect,
    onToken,
    onTyped,
  };
}
