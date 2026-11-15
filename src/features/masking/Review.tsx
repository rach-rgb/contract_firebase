import { useMemo, useState } from "react";
import type { MaskResult } from "@/core/types";
import { typeLabel } from "@/core/labels";
import { MaskedBody } from "./MaskedBody";
import { ReviewLead } from "./ReviewLead";
import { TokenPopover } from "./TokenPopover";
import { useMaskEditor, type ViewMode } from "./useMaskEditor";

interface Props {
  masked: MaskResult;
  kb: string;
  onChange: (next: MaskResult) => void;
  onSend: () => void;
  onCancel: () => void;
}

export function Review({ masked, kb, onChange, onSend, onCancel }: Props) {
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
      <ReviewLead total={total} typeCount={counts.size} kb={kb} />

      <div className="tools" role="toolbar" aria-label="Masking tools">
        <div className="seg" role="group" aria-label="Tool">
          <button
            className="is-dev"
            aria-pressed={tool === "mark"}
            disabled={mode === "original"}
            onClick={() => ed.setTool("mark")}
          >
            Marker
          </button>
          <button
            className="is-dev"
            aria-pressed={tool === "erase"}
            disabled={mode === "original"}
            onClick={() => ed.setTool("erase")}
          >
            Eraser
          </button>
        </div>
        <form onSubmit={ed.onTyped}>
          <input
            value={ed.typed}
            onChange={(e) => ed.setTyped(e.target.value)}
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
              ed.closePop();
            }}
          >
            Your original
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

      <div className="docwrap" ref={ed.wrap}>
        <article
          ref={ed.doc}
          className={`sheet doc ${mode === "masked" && tool === "mark" ? "marking" : ""}`}
          aria-label="Contract text"
          onMouseUp={ed.onSelect}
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
