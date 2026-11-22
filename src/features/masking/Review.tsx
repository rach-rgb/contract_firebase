import { useMemo, useState } from "react";
import type { PrivacyMode } from "@/core/gatekeeper";
import type { MaskResult } from "@/core/types";
import { typeLabel } from "@/core/labels";
import { HIDE_TOOLS, MODE_TEXT, VIEW_LABELS, WHERE } from "@/core/uiText";
import { MaskedBody } from "./MaskedBody";
import { ReviewLead } from "./ReviewLead";
import { TokenPopover } from "./TokenPopover";
import { useMaskEditor, type ViewMode } from "./useMaskEditor";

/** Said when nothing is hidden: what the chosen sharing option will still send. */
const NOTHING_HIDDEN: Record<PrivacyMode, string> = {
  strict: `Nothing is hidden. With “${MODE_TEXT.strict.name}”, the wording of your contract still stays ${WHERE.device.sentence}.`,
  standard: "Nothing is hidden, so any clause the online AI asks to read goes as written.",
};
const STRICT_DOCK_NOTE = `With “${MODE_TEXT.strict.name}”, your contract’s text stays ${WHERE.device.sentence} — these hidden labels are only used in your final report.`;

interface Props {
  masked: MaskResult;
  privacyMode: PrivacyMode;
  onChange: (next: MaskResult) => void;
  onSend: () => void;
  onCancel: () => void;
}

export function Review({ masked, privacyMode, onChange, onSend, onCancel }: Props) {
  const [mode, setMode] = useState<ViewMode>("masked");
  const [focus, setFocus] = useState<string | null>(null);
  const ed = useMaskEditor(masked, mode, onChange);

  const total = masked.map.size;
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const { type } of masked.items.values()) c.set(type, (c.get(type) ?? 0) + 1);
    return c;
  }, [masked]);

  const { status, tool, pop } = ed;

  return (
    <>
      <ReviewLead total={total} typeCount={counts.size} />

      <div className="tools" role="toolbar" aria-label={HIDE_TOOLS.group}>
        <div className="seg" role="group" aria-label="Tool">
          <button
            className="is-dev"
            aria-pressed={tool === "mark"}
            disabled={mode === "original"}
            onClick={() => {
              ed.setTool("mark");
              ed.onSelect();
            }}
          >
            {HIDE_TOOLS.hide}
          </button>
          <button
            className="is-dev"
            aria-pressed={tool === "erase"}
            disabled={mode === "original"}
            onClick={() => ed.setTool("erase")}
          >
            {HIDE_TOOLS.show}
          </button>
        </div>
        <form onSubmit={ed.onTyped}>
          <input
            value={ed.typed}
            onChange={(e) => ed.setTyped(e.target.value)}
            placeholder={HIDE_TOOLS.typedPlaceholder}
            aria-label={HIDE_TOOLS.typedLabel}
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
            {VIEW_LABELS.hidden}
          </button>
          <button
            className="is-dev"
            aria-pressed={mode === "original"}
            onClick={() => {
              setMode("original");
              ed.closePop();
            }}
          >
            {VIEW_LABELS.original}
          </button>
        </div>
      </div>
      <p className={`tool-status${status?.error ? " err" : ""}`} role="status">
        {status?.text}
        {status?.undo && (
          <button className="btn text" onClick={() => ed.undo(status.undo!)}>
            Undo
          </button>
        )}
      </p>

      {total > 0 && (
        <div className="legend" role="group" aria-label={HIDE_TOOLS.filterGroup}>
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

      <div className="docwrap" ref={ed.wrap}>
        <article
          ref={ed.doc}
          className={`sheet doc ${mode === "masked" && tool === "mark" ? "marking" : ""}`}
          aria-label="Contract text"
          onMouseUp={ed.onSelect}
          onTouchEnd={ed.onSelect}
        >
          <MaskedBody masked={masked} mode={mode} tool={tool} focus={focus} onToken={ed.onToken} />
        </article>
        {pop && (
          <TokenPopover
            masked={masked}
            pop={pop}
            onRetype={ed.retype}
            onUnmask={ed.unmask}
            onClose={ed.closePop}
          />
        )}
      </div>
      {(mode === "original" || tool !== "mark") && (
        <p className="sheet-note">
          {mode === "original"
            ? "Highlighted text is what was hidden. This view is only on your screen."
            : "Select a label to show its original again."}
        </p>
      )}

      <div className="dock">
        <div className="dock-in">
          {total === 0 ? (
            <p>{NOTHING_HIDDEN[privacyMode]}</p>
          ) : (
            privacyMode === "strict" && <p>{STRICT_DOCK_NOTE}</p>
          )}
          <div className="actions">
            <button className="btn line" onClick={onCancel}>
              Discard and start over
            </button>
            <button className="btn" onClick={onSend}>
              {total === 0 ? "Send anyway" : "Send for analysis"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
