import { useEffect, useRef } from "react";
import type { MaskResult } from "@/core/types";
import { rules } from "@/infra/config";
import { sourceLabel, typeLabel } from "@/core/labels";
import { POP_WIDTH, type Pop } from "./useMaskEditor";

interface Props {
  masked: MaskResult;
  pop: Pop;
  onRetype: (placeholder: string, type: string) => void;
  onUnmask: (placeholder: string) => void;
  onClose: () => void;
}

/** Popover for one label: its original, how often it appears, type change, show again. */
export function TokenPopover({ masked, pop, onRetype, onUnmask, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // Keep the editor clear of the sticky action bar.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [pop]);

  const item = masked.items.get(pop.placeholder);
  const original = masked.map.get(pop.placeholder);
  if (!item || original === undefined) return null;

  return (
    <div
      ref={ref}
      className="pop"
      role="dialog"
      aria-label="Edit hidden text"
      style={{ left: pop.left, top: pop.top, width: POP_WIDTH }}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <b>{original}</b>
      <small>
        {masked.maskedText.split(pop.placeholder).length - 1}× · Hidden by{" "}
        {sourceLabel(item.source)}
      </small>
      <label>
        Type
        <select value={item.type} onChange={(e) => onRetype(pop.placeholder, e.target.value)}>
          {rules.entityTypes.map((t) => (
            <option key={t} value={t}>
              {typeLabel(t)}
            </option>
          ))}
        </select>
      </label>
      <div className="actions">
        <button className="btn sm" onClick={() => onUnmask(pop.placeholder)}>
          Show again
        </button>
        <button className="btn line sm" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
