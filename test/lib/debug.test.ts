import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function load(hostname: string | null) {
  vi.resetModules();
  vi.unstubAllGlobals();
  if (hostname) vi.stubGlobal("location", { hostname });
  return import("../../src/lib/debug");
}

const okModel = (usage?: object) => ({
  generateContent: vi.fn(async () => ({
    response: { text: () => '{"ok":true}', usageMetadata: usage, inferenceSource: "in_cloud" },
  })),
});

afterEach(() => vi.unstubAllGlobals());

describe("isLocalDebug", () => {
  it.each(["localhost", "127.0.0.1", "[::1]"])("is on for %s", async (h) => {
    expect((await load(h)).isLocalDebug).toBe(true);
  });
  it.each(["localhost.evil.com", "evil-localhost", "192.168.0.5", "example.com"])(
    "is off for %s",
    async (h) => {
      expect((await load(h)).isLocalDebug).toBe(false);
    },
  );
  it("is off when there is no location", async () => {
    expect((await load(null)).isLocalDebug).toBe(false);
  });
});

describe("tracedGenerate off localhost", () => {
  it("passes through, records nothing, ignores mock flags", async () => {
    const d = await load("example.com");
    d.setFlags({ mock: { mask: "mock", cloud: "mock", fallback: "mock" } });
    const model = okModel();
    await d.tracedGenerate("cloud", model, "hi");
    expect(model.generateContent).toHaveBeenCalledOnce();
    expect(d.getDebugSnapshot().traces).toEqual([]);
    expect(d.shouldSkipSetup()).toBe(false);
  });
});

describe("tracedGenerate on localhost", () => {
  let d: Awaited<ReturnType<typeof load>>;
  beforeEach(async () => {
    d = await load("localhost");
  });

  it("records latency, usage, raw output and model name", async () => {
    const model = okModel({ promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 });
    await d.tracedGenerate("cloud", model, "hello", { model: "gemini-x", temperature: 0.2 });
    const [t] = d.getDebugSnapshot().traces;
    expect(t).toMatchObject({
      label: "cloud",
      model: "gemini-x",
      promptChars: 5,
      prompt: "hello",
      configured: { model: "gemini-x", temperature: 0.2 },
      rawText: '{"ok":true}',
      inferenceSource: "in_cloud",
      usage: { prompt: 10, output: 5, total: 15, estimated: false },
    });
    expect(t.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("estimates tokens when usage metadata is missing and flags mask traces as sensitive", async () => {
    await d.tracedGenerate("mask", okModel(), "secret contract text");
    const [t] = d.getDebugSnapshot().traces;
    expect(t.usage?.estimated).toBe(true);
    expect(t.sensitive).toBe(true);
    expect(t.prompt).toBe("secret contract text");
  });

  it("does not flag cloud traces as sensitive (they only carry masked text)", async () => {
    await d.tracedGenerate("cloud", okModel(), "masked");
    expect(d.getDebugSnapshot().traces[0].sensitive).toBe(false);
  });

  it("records browser on-device params for on-device calls only", async () => {
    vi.stubGlobal("LanguageModel", {
      params: async () => ({ defaultTopK: 3, maxTopK: 128, defaultTemperature: 1 }),
    });
    d = await load("localhost");
    vi.stubGlobal("LanguageModel", {
      params: async () => ({ defaultTopK: 3, maxTopK: 128, defaultTemperature: 1 }),
    });
    await d.tracedGenerate("fallback", okModel(), "x");
    await d.tracedGenerate("cloud", okModel(), "x");
    const [dev, cloud] = d.getDebugSnapshot().traces;
    expect(dev.deviceParams).toEqual({ defaultTopK: 3, maxTopK: 128, defaultTemperature: 1 });
    expect(cloud.deviceParams).toBeUndefined();
  });

  it("records errors and rethrows", async () => {
    const model = { generateContent: vi.fn().mockRejectedValue(new Error("boom")) };
    await expect(d.tracedGenerate("cloud", model, "x")).rejects.toThrow("boom");
    expect(d.getDebugSnapshot().traces[0].error).toBe("boom");
  });

  it("skips the model in mock mode and returns the fixture", async () => {
    d.setFlags({ mock: { mask: "off", cloud: "mock", fallback: "off" } });
    const model = okModel();
    const res = await d.tracedGenerate("cloud", model, "x");
    expect(model.generateContent).not.toHaveBeenCalled();
    expect(JSON.parse(res.response.text()).summary).toContain("[MOCK]");
    expect(d.getDebugSnapshot().traces[0].skipped).toBe("mock");
  });

  it("simulates failure without calling the model", async () => {
    d.setFlags({ mock: { mask: "off", cloud: "fail", fallback: "off" } });
    const model = okModel();
    await expect(d.tracedGenerate("cloud", model, "x")).rejects.toThrow("simulated");
    expect(model.generateContent).not.toHaveBeenCalled();
  });

  it("logs download progress and keeps calling the caller's callback", async () => {
    const model = {
      initializeDeviceModel: vi.fn(async (cb?: (p: number) => void) => {
        cb?.(0.5);
        cb?.(1);
      }),
    };
    const seen: number[] = [];
    await d.tracedInit("mask model", model, (p) => seen.push(p));
    expect(seen).toEqual([0.5, 1]);
    const [dl] = d.getDebugSnapshot().downloads;
    expect(dl.samples.map((s) => s.p)).toEqual([0.5, 1]);
    expect(dl.endedAt).toBeDefined();
  });
});

describe("installDebug", () => {
  it("routes modelCalls.generate through tracing on localhost", async () => {
    vi.resetModules();
    vi.stubGlobal("location", { hostname: "localhost" });
    const d = await import("../../src/lib/debug");
    const { generate } = await import("../../src/lib/modelCalls");
    d.installDebug();
    await generate("cloud", okModel(), "hi");
    expect(d.getDebugSnapshot().traces).toHaveLength(1);
  });

  it("leaves modelCalls as a pass-through off localhost", async () => {
    vi.resetModules();
    vi.stubGlobal("location", { hostname: "example.com" });
    const d = await import("../../src/lib/debug");
    const { generate } = await import("../../src/lib/modelCalls");
    d.installDebug();
    const model = okModel();
    await generate("cloud", model, "hi");
    expect(model.generateContent).toHaveBeenCalledOnce();
    expect(d.getDebugSnapshot().traces).toEqual([]);
  });
});
