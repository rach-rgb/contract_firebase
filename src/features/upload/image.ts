import { budgets } from "@/infra/config";
import { createOcrWorker } from "./ocr";
import { normalizeText } from "./pdfText";

/**
 * Read the text of a contract photo/scan (JPG) with on-device OCR (English).
 * The Nano model only receives the recognized text, never the image.
 */
export async function extractImageText(
  file: File,
  onProgress?: (msg: string) => void,
): Promise<string> {
  const cfg = budgets.upload.image;
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Could not decode the image. Choose a valid JPG file.");
  });
  const pixels = bitmap.width * bitmap.height;
  bitmap.close();
  if (pixels > cfg.maxPixels)
    throw new Error(`The image is too large (max ${cfg.maxPixels / 1_000_000} megapixels).`);

  onProgress?.("Running OCR on this device…");
  const worker = await createOcrWorker();
  try {
    const { data } = await worker.recognize(file);
    return normalizeText(data.text);
  } finally {
    await worker.terminate();
  }
}
