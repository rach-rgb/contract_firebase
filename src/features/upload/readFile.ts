import { budgets } from "@/infra/config";
import { extractImageText } from "./image";
import { extractPdfText } from "./pdf";
import type { FileKind } from "./validateFile";

const readTextFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.readAsText(file, "UTF-8");
  });

/**
 * Read a validated upload into plain text, entirely in the browser.
 * Every format is reduced to text here: the on-device model never receives a PDF or image.
 */
export async function readUpload(
  file: File,
  kind: FileKind,
  onNote?: (msg: string) => void,
): Promise<string> {
  if (kind === "txt") return readTextFile(file);
  const text =
    kind === "pdf"
      ? (await extractPdfText(file, onNote)).text
      : await extractImageText(file, onNote);
  if (text.length > budgets.upload.pdf.maxChars) {
    throw new Error(
      `The document has too much text (max ${budgets.upload.pdf.maxChars} characters).`,
    );
  }
  return text;
}
