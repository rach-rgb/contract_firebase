import { useMemo, useState } from "react";
import type { MaskResult } from "@/core/types";
import { sourceLabel, typeLabel } from "@/core/labels";
import { splitPlaceholders } from "@/core/placeholders";
import { Callout } from "@/components/Callout";

interface Props {
  masked: MaskResult;
  kb: string;
  onSend: () => void;
  onCancel: () => void;
}

export function Review({ masked, kb, onSend, onCancel }: Props) {
  const [mode, setMode] = useState<"masked" | "original">("masked");
  const [focus, setFocus] = useState<string | null>(null);
  const [peek, setPeek] = useState<Set<string>>(new Set());

  const total = masked.map.size;
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const { type } of masked.items.values()) c.set(type, (c.get(type) ?? 0) + 1);
    return c;
  }, [masked]);
  const segments = useMemo(() => splitPlaceholders(masked.maskedText), [masked]);

  const togglePeek = (ph: string) =>
    setPeek((prev) => {
      const next = new Set(prev);
      if (!next.delete(ph)) next.add(ph);
      return next;
    });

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
    const open = peek.has(ph);
    return (
      <button
        key={i}
        type="button"
        className={`tok${open ? " peek" : ""}${dim}`}
        aria-pressed={open}
        title={
          open
            ? `Found by ${sourceLabel(item.source)}. Only you can see this.`
            : `Select to peek at the original. Found by ${sourceLabel(item.source)}.`
        }
        onClick={() => togglePeek(ph)}
      >
        {open ? original : ph}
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
            masked version, about {kb} KB, is sent.
          </>
        )}
      </p>
      {total === 0 && (
        <Callout kind="warn" title="Nothing was masked">
          If this contract names people, companies, amounts or accounts, masking may have missed
          them. Cancel and check the file before you send.
        </Callout>
      )}

      <div className="bar">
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
            onClick={() => setMode("original")}
          >
            Your original
          </button>
        </div>
      </div>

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

      <article className="sheet doc" aria-label="Contract text">
        {body}
      </article>
      <p className="sheet-note">
        {mode === "original"
          ? "Highlighted text is what was masked. This view is only on your screen."
          : "Select a placeholder to peek at the original. Masking can’t be edited yet."}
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
