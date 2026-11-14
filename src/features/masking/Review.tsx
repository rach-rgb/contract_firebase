import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import type { MaskResult } from "@/core/types";
import { rules } from "@/infra/config";
import { sourceLabel, typeLabel } from "@/core/labels";
import { splitPlaceholders } from "@/core/placeholders";
import { Callout } from "@/components/Callout";
import { addMask, removeMask, retypeMask, type EditOutcome } from "./editMask";

interface Props {
  masked: MaskResult;
  kb: string;
  onChange: (next: MaskResult) => void;
  onSend: () => void;
  onCancel: () => void;
}

type Tool = "mark" | "erase";
interface Status {
  text: string;
  error?: boolean;
  /** The state before the change, so it can be undone. */
  undo?: MaskResult;
}
interface Pop {
  placeholder: string;
  left: number;
  top: number;
}

const POP_WIDTH = 248;
const quoteOf = (s: string) => `“${s.length > 28 ? `${s.slice(0, 28)}…` : s}”`;

export function Review({ masked, kb, onChange, onSend, onCancel }: Props) {
  const [mode, setMode] = useState<"masked" | "original">("masked");
  const [tool, setTool] = useState<Tool>("mark");
  const [focus, setFocus] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [pop, setPop] = useState<Pop | null>(null);
  const [typed, setTyped] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  const doc = useRef<HTMLElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  // Keep the editor clear of the sticky action bar.
  useEffect(() => popRef.current?.scrollIntoView({ block: "nearest" }), [pop]);

  const total = masked.map.size;
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const { type } of masked.items.values()) c.set(type, (c.get(type) ?? 0) + 1);
    return c;
  }, [masked]);
  const segments = useMemo(() => splitPlaceholders(masked.maskedText), [masked]);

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
      top: r.bottom - box.top + 6,
    });
  };

  const onTyped = (e: FormEvent) => {
    e.preventDefault();
    if (!typed.trim()) return;
    const out = addMask(masked, typed);
    apply(out);
    if (out.ok) setTyped("");
  };

  const popItem = pop ? masked.items.get(pop.placeholder) : undefined;
  const popOriginal = pop ? masked.map.get(pop.placeholder) : undefined;

  const body = segments.map((seg, i) => {
    if (typeof seg === "string") return seg;
    const ph = seg.placeholder;
    const item = masked.items.get(ph);
    const original = masked.map.get(ph);
    if (!item || original === undefined) return ph;
    const dim = focus && focus !== item.type ? " dim" : "";
    if (mode === "original")
      return (
        <span key={i} className={`orig${dim}`}>
          {original}
        </span>
      );
    return (
      <button
        key={i}
        type="button"
        className={`tok${item.source === "user" ? " mine" : ""}${tool === "erase" ? " erase" : ""}${dim}`}
        title={
          tool === "erase"
            ? "Select to show the original again."
            : `Select to edit. Masked by ${sourceLabel(item.source)}.`
        }
        onClick={(e) => onToken(e, ph)}
      >
        {ph}
      </button>
    );
  });

  return (
    <>
      <h1>Check what the cloud will receive</h1>
      <p className="lead">
        {total === 0 ? (
          "We found nothing to mask in this file."
        ) : (
          <>
            <strong>
              {total} {total === 1 ? "item" : "items"}
            </strong>{" "}
            across {counts.size} {counts.size === 1 ? "type was" : "types were"} replaced. Only the
            masked version, about {kb} KB, is sent. Use the marker to hide more, or the eraser to
            show a value again.
          </>
        )}
      </p>
      {total === 0 && (
        <Callout kind="warn" title="Nothing was masked">
          If this contract names people, companies, amounts or accounts, masking may have missed
          them. Select them with the marker, or cancel and check the file before you send.
        </Callout>
      )}

      <div className="tools" role="toolbar" aria-label="Masking tools">
        <div className="seg" role="group" aria-label="Tool">
          <button
            className="is-dev"
            aria-pressed={tool === "mark"}
            disabled={mode === "original"}
            onClick={() => setTool("mark")}
          >
            Marker
          </button>
          <button
            className="is-dev"
            aria-pressed={tool === "erase"}
            disabled={mode === "original"}
            onClick={() => setTool("erase")}
          >
            Eraser
          </button>
        </div>
        <form onSubmit={onTyped}>
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Or type text to hide"
            aria-label="Text to mask"
            autoComplete="off"
            disabled={mode === "original"}
          />
        </form>
        <div className="seg" role="group" aria-label="Which version to show">
          <button
            className="is-cloud"
            aria-pressed={mode === "masked"}
            onClick={() => setMode("masked")}
          >
            What the cloud sees
          </button>
          <button
            className="is-dev"
            aria-pressed={mode === "original"}
            onClick={() => {
              setMode("original");
              setPop(null);
            }}
          >
            Your original
          </button>
        </div>
      </div>
      <p className={`tool-status${status?.error ? " err" : ""}`} role="status">
        {status?.text}
        {status?.undo && (
          <button
            className="btn text"
            onClick={() => {
              onChange(status.undo!);
              setStatus({ text: "Undone" });
              setPop(null);
            }}
          >
            Undo
          </button>
        )}
      </p>

      {total > 0 && (
        <div className="legend" role="group" aria-label="Filter by type">
          {[...counts].map(([type, n]) => (
            <button
              key={type}
              className="chip"
              aria-pressed={focus === type}
              onClick={() => setFocus(focus === type ? null : type)}
            >
              {typeLabel(type)} ×{n}
            </button>
          ))}
        </div>
      )}

      <div className="docwrap" ref={wrap}>
        <article
          ref={doc}
          className={`sheet doc ${mode === "masked" && tool === "mark" ? "marking" : ""}`}
          aria-label="Contract text"
          onMouseUp={onSelect}
        >
          {body}
        </article>
        {pop && popItem && popOriginal !== undefined && (
          <div
            ref={popRef}
            className="pop"
            role="dialog"
            aria-label="Edit mask"
            style={{ left: pop.left, top: pop.top, width: POP_WIDTH }}
            onKeyDown={(e) => e.key === "Escape" && setPop(null)}
          >
            <b>{popOriginal}</b>
            <small>
              {masked.maskedText.split(pop.placeholder).length - 1}× · Masked by{" "}
              {sourceLabel(popItem.source)}
            </small>
            <label>
              Type
              <select
                value={popItem.type}
                onChange={(e) => {
                  const next = retypeMask(masked, pop.placeholder, e.target.value);
                  setStatus({ text: `Changed type to ${typeLabel(e.target.value)}`, undo: masked });
                  setPop(null);
                  onChange(next);
                }}
              >
                {rules.entityTypes.map((t) => (
                  <option key={t} value={t}>
                    {typeLabel(t)}
                  </option>
                ))}
              </select>
            </label>
            <div className="actions">
              <button className="btn sm" onClick={() => unmask(pop.placeholder)}>
                Show again
              </button>
              <button className="btn line sm" onClick={() => setPop(null)}>
                Close
              </button>
            </div>
          </div>
        )}
      </div>
      <p className="sheet-note">
        {mode === "original"
          ? "Highlighted text is what was masked. This view is only on your screen."
          : tool === "mark"
            ? "Select text in the contract to hide it everywhere it appears. Masks you add are not saved to your history."
            : "Select a placeholder to show its original again."}
      </p>

      <div className="dock">
        <div className="dock-in">
          <p>
            {total === 0
              ? "You can still send, but the full text goes as written."
              : "Originals stay in this tab. Closing it erases them."}
          </p>
          <div className="actions">
            <button className="btn line" onClick={onCancel}>
              Discard and start over
            </button>
            <button className="btn" onClick={onSend}>
              {total === 0 ? "Send anyway" : "Send masked text for analysis"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
