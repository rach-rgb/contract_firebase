import { describe, expect, it } from "vitest";
import { diagnoseDevice, type DeviceProbe } from "@/features/setup/env";

const DESKTOP_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36";
const FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0";

const withApi = (state: string | Error): DeviceProbe => ({
  userAgent: DESKTOP_CHROME,
  languageModel: {
    availability: () => (state instanceof Error ? Promise.reject(state) : Promise.resolve(state)),
  },
});

describe("diagnoseDevice", () => {
  it("reports available with no fixes", async () => {
    expect(await diagnoseDevice(withApi("available"))).toEqual({
      availability: "available",
      reason: "",
      fixes: [],
    });
  });

  it.each(["downloadable", "downloading"])("treats %s as downloadable", async (state) => {
    expect((await diagnoseDevice(withApi(state))).availability).toBe("downloadable");
  });

  it("explains hardware limits when the API says unavailable", async () => {
    const d = await diagnoseDevice(withApi("unavailable"));
    expect(d.availability).toBe("unavailable");
    expect(d.reason).toMatch(/requirements/);
    expect(d.fixes.join(" ")).toMatch(/on-device-internals/);
  });

  it("is unavailable, not an error, when availability() throws", async () => {
    const d = await diagnoseDevice(withApi(new Error("boom")));
    expect(d.availability).toBe("unavailable");
  });

  it("points mobile users to desktop Chrome", async () => {
    const d = await diagnoseDevice({ userAgent: ANDROID_CHROME });
    expect(d.availability).toBe("unavailable");
    expect(d.reason).toMatch(/Mobile/);
  });

  it("points other browsers to Chrome", async () => {
    const d = await diagnoseDevice({ userAgent: FIREFOX });
    expect(d.fixes[0]).toMatch(/Google Chrome/);
  });

  it("suggests updating and the flag when desktop Chrome lacks the API", async () => {
    const d = await diagnoseDevice({ userAgent: DESKTOP_CHROME });
    expect(d.reason).toMatch(/Chrome 141/);
    expect(d.fixes.join(" ")).toMatch(/prompt-api-for-gemini-nano/);
  });

  it("always offers the topics-only path when unavailable", async () => {
    const d = await diagnoseDevice({ userAgent: FIREFOX });
    expect(d.fixes.at(-1)).toMatch(/topics only/);
  });

  it("explains phone limits, not Chrome settings, in the Android app", async () => {
    const d = await diagnoseDevice({
      ...withApi("unavailable"),
      userAgent: ANDROID_CHROME,
      nativeApp: true,
    });
    expect(d.availability).toBe("unavailable");
    expect(d.reason).toMatch(/phone/);
    expect(d.fixes.join(" ")).not.toContain("chrome://");
    expect(d.fixes.join(" ")).toMatch(/AICore/);
  });

  it("treats a native status failure as an unavailable phone", async () => {
    const d = await diagnoseDevice({ ...withApi(new Error("no Firebase")), nativeApp: true });
    expect(d.reason).toMatch(/phone/);
  });
});
