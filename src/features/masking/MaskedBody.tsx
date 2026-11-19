import { type MouseEvent } from "react";
import type { MaskResult } from "@/core/types";
import { sourceLabel } from "@/core/labels";
import { splitPlaceholders } from "@/core/placeholders";
import type { Tool, ViewMode } from "./useMaskEditor";

interface Props {
  masked: MaskResult;
  mode: ViewMode;
  tool: Tool;
  /** Entity type to highlight; other types are dimmed. */
  focus: string | null;
  onToken: (e: MouseEvent<HTMLButtonElement>, placeholder: string) => void;
}

/** The contract text with each placeholder as a button (masked view) or its original (original view). */
export function MaskedBody({ masked, mode, tool, focus, onToken }: Props) {
  const segments = splitPlaceholders(masked.maskedText);
  return (
    <>
      {segments.map((seg, i) => {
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
                : `Select to edit. Hidden by ${sourceLabel(item.source)}.`
            }
            onClick={(e) => onToken(e, ph)}
          >
            {ph}
          </button>
        );
      })}
    </>
  );
}
