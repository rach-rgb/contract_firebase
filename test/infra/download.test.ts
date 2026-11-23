import { beforeEach, describe, expect, it, vi } from "vitest";

const writeFileMock = vi.fn();
const deleteFileMock = vi.fn();
const shareMock = vi.fn();

vi.mock("@capacitor/filesystem", () => ({
  Directory: { Cache: "CACHE" },
  Filesystem: { writeFile: writeFileMock, deleteFile: deleteFileMock },
}));

vi.mock("@capacitor/share", () => ({
  Share: { share: shareMock },
}));

vi.mock("@/infra/platform", () => ({
  isNativeApp: true,
}));

describe("downloadFile on Android app", () => {
  beforeEach(() => {
    writeFileMock.mockReset().mockResolvedValue({ uri: "file:///cache/report.md" });
    deleteFileMock.mockReset().mockResolvedValue(undefined);
    shareMock.mockReset();
    vi.stubGlobal(
      "FileReader",
      class {
        result: string | null = null;
        onload: (() => void) | null = null;
        readAsDataURL() {
          this.result = "data:text/markdown;base64,SGVsbG8=";
          this.onload?.();
        }
      },
    );
  });

  it("deletes the cached report file after sharing succeeds", async () => {
    shareMock.mockResolvedValue({});
    const { downloadMarkdown } = await import("@/infra/download");
    downloadMarkdown("report.md", "# Hello");
    await vi.waitFor(() => expect(deleteFileMock).toHaveBeenCalled());
    expect(deleteFileMock).toHaveBeenCalledWith({ path: "report.md", directory: "CACHE" });
  });

  it("deletes the cached report file even when the user cancels sharing", async () => {
    shareMock.mockRejectedValue(new Error("Share canceled"));
    const { downloadMarkdown } = await import("@/infra/download");
    downloadMarkdown("report.md", "# Hello");
    await vi.waitFor(() => expect(deleteFileMock).toHaveBeenCalled());
    expect(deleteFileMock).toHaveBeenCalledWith({ path: "report.md", directory: "CACHE" });
  });
});
