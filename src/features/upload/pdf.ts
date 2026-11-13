import * as pdfjs from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { budgets } from "@/infra/config";
import { itemsToText, joinPages, needsOcr, normalizeText, type PdfTextItem } from "./pdfText";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfResult {
  text: string;
  /** Number of pages that had no text layer and were read with OCR. */
  ocrPages: number;
  pageCount: number;
}

/** OCR engine files are self-hosted (public/ocr) so nothing is fetched from a CDN. */
function ocrUrl(name: string) {
  return new URL(`${import.meta.env.BASE_URL}ocr/${name}`, window.location.origin).toString();
}

/**
 * Extract text from a PDF entirely in the browser. Pages with a text layer use it;
 * scanned pages are rendered to a canvas and read with Tesseract OCR (English).
 * The file bytes and the text never leave the page.
 */
export async function extractPdfText(
  file: File,
  onProgress?: (msg: string) => void,
): Promise<PdfResult> {
  const cfg = budgets.upload.pdf;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  let worker: import("tesseract.js").Worker | null = null;
  try {
    if (doc.numPages > cfg.maxPages)
      throw new Error(`The PDF has ${doc.numPages} pages (max ${cfg.maxPages}).`);

    const pages: string[] = [];
    let ocrPages = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress?.(`Reading PDF page ${n}/${doc.numPages}…`);
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      let text = itemsToText(content.items as PdfTextItem[]);

      if (needsOcr(text, cfg.minCharsPerPage)) {
        onProgress?.(`Page ${n}/${doc.numPages} looks scanned. Running OCR on this device…`);
        worker ??= await createOcrWorker();
        const viewport = page.getViewport({ scale: cfg.ocrScale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext("2d")!, canvas, viewport }).promise;
        const { data } = await worker.recognize(canvas);
        canvas.width = canvas.height = 0; // release the bitmap
        text = normalizeText(data.text);
        ocrPages++;
      }
      pages.push(text);
      page.cleanup();
    }
    return { text: joinPages(pages), ocrPages, pageCount: doc.numPages };
  } finally {
    await worker?.terminate();
    await task.destroy();
  }
}

async function createOcrWorker() {
  const { createWorker } = await import("tesseract.js");
  return createWorker("eng", 1, {
    workerPath: ocrUrl("worker.min.js"),
    corePath: ocrUrl(""),
    langPath: ocrUrl(""),
    gzip: true,
    cacheMethod: "none", // don't persist anything derived from the contract
  });
}
