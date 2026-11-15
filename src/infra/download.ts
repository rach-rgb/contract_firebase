/** Hand a file to the browser as a local download. Nothing leaves the device. */
export function downloadFile(name: string, data: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const downloadMarkdown = (name: string, text: string) =>
  downloadFile(name, text, "text/markdown;charset=utf-8");
