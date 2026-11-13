import { budgets } from "@/infra/config";
import { extractPdfText } from "./pdf";
import type { FileKind } from "./validateFile";

const readTextFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.readAsText(file, "UTF-8");
  });

/** Read a validated upload into plain text, entirely in the browser. */
export async function readUpload(
  file: File,
  kind: FileKind,
  onNote?: (msg: string) => void,
): Promise<string> {
  if (kind === "txt") return readTextFile(file);
  const { text } = await extractPdfText(file, onNote);
  if (text.length > budgets.upload.pdf.maxChars) {
    throw new Error(
      `The document has too much text (max ${budgets.upload.pdf.maxChars} characters).`,
    );
  }
  return text;
}
