import { budgets } from "@/infra/config";

export type FileKind = "pdf" | "txt";

export type FileCheck = { ok: true; kind: FileKind } | { ok: false; title: string; hint: string };

type UploadLimits = typeof budgets.upload;

/** Check extension and size before reading anything. Pure: limits can be injected for tests. */
export function validateFile(
  file: { name: string; size: number },
  limits: UploadLimits = budgets.upload,
): FileCheck {
  const name = file.name.toLowerCase();
  const kind: FileKind | null = name.endsWith(".pdf")
    ? "pdf"
    : name.endsWith(".txt")
      ? "txt"
      : null;
  if (!kind) {
    const maxKb = limits.maxBytes / 1024;
    const pdfMb = limits.pdf.maxBytes / 1024 / 1024;
    return {
      ok: false,
      title: `“${file.name}” isn’t a .txt or .pdf file.`,
      hint: `Choose a UTF-8 .txt file up to ${maxKb} KB, or a PDF up to ${pdfMb} MB.`,
    };
  }
  const maxBytes = kind === "pdf" ? limits.pdf.maxBytes : limits.maxBytes;
  if (file.size > maxBytes) {
    return {
      ok: false,
      title: `“${file.name}” is ${Math.round(file.size / 1024)} KB, over the ${Math.round(maxBytes / 1024)} KB limit.`,
      hint: "Choose a smaller file.",
    };
  }
  return { ok: true, kind };
}
