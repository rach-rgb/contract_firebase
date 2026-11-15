/** OCR engine files are self-hosted (public/ocr) so nothing is fetched from a CDN. */
function ocrUrl(name: string) {
  return new URL(`${import.meta.env.BASE_URL}ocr/${name}`, window.location.origin).toString();
}

/** English Tesseract worker. Nothing derived from the contract is cached. */
export async function createOcrWorker() {
  const { createWorker } = await import("tesseract.js");
  return createWorker("eng", 1, {
    workerPath: ocrUrl("worker.min.js"),
    corePath: ocrUrl(""),
    langPath: ocrUrl(""),
    gzip: true,
    cacheMethod: "none",
  });
}
