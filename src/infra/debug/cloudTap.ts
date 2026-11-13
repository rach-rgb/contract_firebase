import { isLocalDebug } from "./local";

// ---- cloud raw response tap (the SDK does not expose `modelVersion`) -------------------------

interface CloudTap {
  modelVersion?: string;
  raw?: string;
}
let lastCloudTap = null as CloudTap | null;
export const takeCloudTap = (): CloudTap | null => lastCloudTap;

if (isLocalDebug && typeof window !== "undefined" && typeof window.fetch === "function") {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await realFetch(input, init);
    try {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes(":generateContent")) {
        // Clone so the SDK still reads the original body. Cloud requests carry masked text only.
        const body = await res.clone().text();
        let modelVersion: string | undefined;
        try {
          modelVersion = (JSON.parse(body) as { modelVersion?: string }).modelVersion;
        } catch {
          /* non-JSON body */
        }
        lastCloudTap = { modelVersion, raw: body };
      }
    } catch {
      /* tapping must never break the real call */
    }
    return res;
  };
}
export const resetCloudTap = () => {
  lastCloudTap = null;
};
