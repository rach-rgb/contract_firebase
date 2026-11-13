/** Minimal shape of a pdf.js text item (marked-content items have no `str`). */
export interface PdfTextItem {
  str?: string;
  hasEOL?: boolean;
}

/** Rebuild readable lines from pdf.js text items of one page. */
export function itemsToText(items: PdfTextItem[]): string {
  let out = "";
  for (const it of items) {
    if (typeof it.str !== "string") continue;
    out += it.str;
    if (it.hasEOL) out += "\n";
  }
  return normalizeText(out);
}

/** Tidy extracted/OCR text: fix hyphenated line breaks, collapse whitespace, keep paragraphs. */
export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2") // "confi-\ndential" -> "confidential"
    .replace(/[ \t ]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A page with (almost) no text layer is treated as a scan and sent to OCR. */
export function needsOcr(pageText: string, minChars: number): boolean {
  return pageText.replace(/\s/g, "").length < minChars;
}

/** Join pages with a blank line so chunking sees page boundaries as paragraphs. */
export function joinPages(pages: string[]): string {
  return pages
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n\n");
}
