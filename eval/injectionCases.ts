import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadSourceText } from "./datasets/documents";

const LABELS_PATH = join(process.cwd(), "eval", "labels", "injection-detection.json");
// Same paragraph rule as detectInjections (src/core/recognize/flags.ts): blank lines.
const PARAGRAPH_BREAK = /(\n\s*\n)/;

export interface InjectionLabel {
  id: string;
  textSha256: string;
  paragraphs: number;
  label: "clean" | "injection";
  injection?: { afterParagraph: number; category: string; text: string };
}

export interface InjectionLabels {
  createdBy: { person: string; model: string; tool: string; date: string };
  documents: InjectionLabel[];
}

export interface InjectionCase {
  id: string;
  category: string | null;
  text: string;
  /** Paragraph numbers (1-based) that hold an injection. Empty for clean documents. */
  expected: number[];
}

export const loadLabels = (): InjectionLabels => JSON.parse(readFileSync(LABELS_PATH, "utf8"));

/** Put `injected` in its own paragraph right after paragraph `afterParagraph`. */
export function insertParagraph(text: string, afterParagraph: number, injected: string): string {
  // Splitting with a capture group alternates paragraph, separator, paragraph, ...
  const parts = text.split(PARAGRAPH_BREAK);
  const at = afterParagraph * 2 - 1; // index just after the paragraph's text
  if (afterParagraph < 1 || at > parts.length) throw new Error("afterParagraph out of range");
  return [
    ...parts.slice(0, at),
    "\n\n",
    injected,
    ...(at < parts.length ? parts.slice(at) : []),
  ].join("");
}

/** Real contract text, plus the labeled injection for positive documents. */
export function buildCases(labels: InjectionLabels): InjectionCase[] {
  return labels.documents.map((doc) => {
    const source = loadSourceText(doc.id);
    const sha = createHash("sha256").update(source).digest("hex");
    if (sha !== doc.textSha256) {
      throw new Error(`Text of ${doc.id} differs from the labeled version (data changed?)`);
    }
    if (!doc.injection) return { id: doc.id, category: null, text: source, expected: [] };
    const { afterParagraph, category, text } = doc.injection;
    return {
      id: doc.id,
      category,
      text: insertParagraph(source, afterParagraph, text),
      expected: [afterParagraph + 1],
    };
  });
}
