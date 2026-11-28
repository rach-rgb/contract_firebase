import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { isNativeApp } from "./platform";

function base64Of(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the file"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Android WebView ignores `<a download>`: write the file to the app's private cache and open the
 * system share sheet, so the user picks where it goes (Files, Drive, mail). Nothing is sent by us.
 */
async function shareFromApp(name: string, blob: Blob): Promise<void> {
  const { uri } = await Filesystem.writeFile({
    path: name,
    data: await base64Of(blob),
    directory: Directory.Cache,
  });
  try {
    await Share.share({ title: name, files: [uri] });
  } finally {
    // Remove the restored report from app cache as soon as the share sheet closes.
    await Filesystem.deleteFile({ path: name, directory: Directory.Cache }).catch(() => {});
  }
}

/** Hand a file to the browser as a local download. Nothing leaves the device. */
export function downloadFile(name: string, data: BlobPart, type: string): void {
  const blob = new Blob([data], { type });
  if (isNativeApp) {
    void shareFromApp(name, blob).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(blob);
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
