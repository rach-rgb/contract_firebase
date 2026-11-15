import { budgets } from "@/infra/config";

/** `txt` covers plain text and Markdown; `image` is JPG. */
export type FileKind = "pdf" | "txt" | "image";

export type FileCheck = { ok: true; kind: FileKind } | { ok: false; title: string; hint: string };

type UploadLimits = typeof budgets.upload;

const EXTENSIONS: Record<string, FileKind> = {
  ".txt": "txt",
  ".md": "txt",
  ".markdown": "txt",
  ".pdf": "pdf",
  ".jpg": "image",
  ".jpeg": "image",
};

/** Check extension and size before reading anything. Pure: limits can be injected for tests. */
export function validateFile(
  file: { name: string; size: number },
  limits: UploadLimits = budgets.upload,
): FileCheck {
  const name = file.name.toLowerCase();
  const ext = Object.keys(EXTENSIONS).find((e) => name.endsWith(e));
  const kind = ext ? EXTENSIONS[ext] : null;
  const maxBytesByKind = {
    txt: limits.maxBytes,
    pdf: limits.pdf.maxBytes,
    image: limits.image.maxBytes,
  };
  if (!kind) {
    const mb = (n: number) => n / 1024 / 1024;
    return {
      ok: false,
      title: `“${file.name}” isn’t a .txt, .md, .pdf or .jpg file.`,
      hint: `Choose a UTF-8 text or Markdown file up to ${limits.maxBytes / 1024} KB, a PDF up to ${mb(limits.pdf.maxBytes)} MB, or a JPG up to ${mb(limits.image.maxBytes)} MB.`,
    };
  }
  const maxBytes = maxBytesByKind[kind];
  if (file.size > maxBytes) {
    return {
      ok: false,
      title: `“${file.name}” is ${Math.round(file.size / 1024)} KB, over the ${Math.round(maxBytes / 1024)} KB limit.`,
      hint: "Choose a smaller file.",
    };
  }
  return { ok: true, kind };
}
