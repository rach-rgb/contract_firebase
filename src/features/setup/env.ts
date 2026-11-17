/** Three-state on-device model availability, from the browser's Prompt API (`LanguageModel`). */
export type DeviceAvailability = "available" | "downloadable" | "unavailable";

export interface DeviceDiagnosis {
  availability: DeviceAvailability;
  /** One sentence on why the on-device model cannot be used; empty unless unavailable. */
  reason: string;
  /** Steps the user can try; empty unless unavailable. */
  fixes: string[];
}

/** What the diagnosis reads from the browser, so tests can supply it. */
export interface DeviceProbe {
  userAgent: string;
  languageModel?: { availability(): Promise<string> };
}

const CHROME_FLAG = "chrome://flags/#prompt-api-for-gemini-nano";
const INTERNALS_PAGE = "chrome://on-device-internals";
const STRICT_NOTE = "You can still analyze in Strict mode (SCR only) without the on-device model.";

const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile/i;
const OTHER_BROWSER_UA = /Edg\/|OPR\/|Brave|Firefox\/|SamsungBrowser/i;
const CHROME_UA = /Chrome\/(\d+)/;

const AVAILABLE: DeviceDiagnosis = { availability: "available", reason: "", fixes: [] };
const DOWNLOADABLE: DeviceDiagnosis = { availability: "downloadable", reason: "", fixes: [] };

const unavailable = (reason: string, fixes: string[]): DeviceDiagnosis => ({
  availability: "unavailable",
  reason,
  fixes: [...fixes, STRICT_NOTE],
});

export function browserProbe(): DeviceProbe {
  const lm = (globalThis as { LanguageModel?: DeviceProbe["languageModel"] }).LanguageModel;
  return { userAgent: navigator.userAgent, languageModel: lm };
}

/** The Prompt API is missing: say why from the browser, using the user agent only as a hint. */
function diagnoseMissingApi(userAgent: string): DeviceDiagnosis {
  if (MOBILE_UA.test(userAgent)) {
    return unavailable("Mobile browsers don't provide the on-device model.", [
      "Open this page in desktop Chrome on Windows, macOS, Linux or ChromeOS.",
    ]);
  }
  const chrome = CHROME_UA.exec(userAgent);
  if (!chrome || OTHER_BROWSER_UA.test(userAgent)) {
    return unavailable("This browser doesn't expose Chrome's on-device AI (Prompt API).", [
      "Open this page in desktop Google Chrome.",
    ]);
  }
  return unavailable(`Chrome ${chrome[1]} doesn't expose the on-device AI (Prompt API).`, [
    "Update Chrome to the latest version, then restart it.",
    `Open ${CHROME_FLAG}, set it to Enabled, and relaunch Chrome.`,
    "If a managed device blocks it, ask your administrator to allow on-device AI.",
  ]);
}

/** Reads the browser's own answer instead of guessing from the user agent. */
export async function diagnoseDevice(
  probe: DeviceProbe = browserProbe(),
): Promise<DeviceDiagnosis> {
  const lm = probe.languageModel;
  if (!lm) return diagnoseMissingApi(probe.userAgent);
  let state: string;
  try {
    state = await lm.availability();
  } catch {
    return unavailable("The browser could not report whether the on-device model is available.", [
      `Open ${INTERNALS_PAGE} to see the model status, then reload this page.`,
    ]);
  }
  if (state === "available") return AVAILABLE;
  if (state === "downloadable" || state === "downloading") return DOWNLOADABLE;
  return unavailable("This device doesn't meet the on-device model requirements.", [
    "Free up disk space: Chrome needs several GB free to store the model.",
    "Use a desktop with enough memory, and a supported OS (Windows 10/11, macOS 13+, Linux, ChromeOS).",
    `Open ${INTERNALS_PAGE} to see why, then press Check again.`,
  ]);
}
