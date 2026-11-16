import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function load(hostname: string | null) {
  vi.resetModules();
  vi.unstubAllGlobals();
  if (hostname) vi.stubGlobal("location", { hostname });
  return import("@/infra/debug");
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

  it("skips the model in mock mode and returns the captured cloud response", async () => {
    d.setFlags({ mock: { mask: "off", cloud: "mock", fallback: "off" } });
    const model = okModel();
    const res = await d.tracedGenerate("cloud", model, "x");
    expect(model.generateContent).not.toHaveBeenCalled();
    expect(JSON.parse(res.response.text()).risks).toHaveLength(4);
    expect(res.response.usageMetadata).toMatchObject({ promptTokenCount: 325 });
    const [t] = d.getDebugSnapshot().traces;
    expect(t).toMatchObject({
      skipped: "mock",
      modelVersion: "gemini-3.8-flash",
      usage: { prompt: 325, output: 332, thoughts: 543, total: 1200, estimated: false },
    });
    expect(JSON.parse(t.rawResponse!).candidates[0].finishReason).toBe("STOP");
  });

  it("mocks the on-device steps with on-device responses (estimated tokens)", async () => {
    d.setFlags({ mock: { mask: "mock", cloud: "off", fallback: "mock" } });
    const res = await d.tracedGenerate("mask", okModel(), "x");
    expect(JSON.parse(res.response.text()).entities.length).toBeGreaterThan(0);
    await d.tracedGenerate("fallback", okModel(), "x");
    for (const t of d.getDebugSnapshot().traces) {
      expect(t.inferenceSource).toBe("on_device");
      expect(t.usage?.estimated).toBe(true);
    }
  });

  it("records thoughts tokens from real usage metadata", async () => {
    const model = okModel({
      promptTokenCount: 1,
      candidatesTokenCount: 2,
      thoughtsTokenCount: 3,
      totalTokenCount: 6,
    });
    await d.tracedGenerate("cloud", model, "x");
    expect(d.getDebugSnapshot().traces[0].usage?.thoughts).toBe(3);
  });

  it("mask mock entities all occur in the sample NDA (the masker drops unknown ones)", async () => {
    const { SAMPLE_NDA } = await import("@/features/upload/sample");
    d.setFlags({ mock: { mask: "mock", cloud: "off", fallback: "off" } });
    const res = await d.tracedGenerate("mask", okModel(), "x");
    for (const e of JSON.parse(res.response.text()).entities) {
      expect(SAMPLE_NDA).toContain(e.text);
    }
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
    const d = await import("@/infra/debug");
    const { generate } = await import("@/infra/modelCalls");
    d.installDebug();
    await generate("cloud", okModel(), "hi");
    expect(d.getDebugSnapshot().traces).toHaveLength(1);
  });

  it("leaves modelCalls as a pass-through off localhost", async () => {
    vi.resetModules();
    vi.stubGlobal("location", { hostname: "example.com" });
    const d = await import("@/infra/debug");
    const { generate } = await import("@/infra/modelCalls");
    d.installDebug();
    const model = okModel();
    await generate("cloud", model, "hi");
    expect(model.generateContent).toHaveBeenCalledOnce();
    expect(d.getDebugSnapshot().traces).toEqual([]);
  });
});

describe("finishReason and runLatencyProbe", () => {
  it("records finishReason on real tracedGenerate calls", async () => {
    const d = await load("localhost");
    const model = {
      generateContent: vi.fn(async () => ({
        response: {
          text: () => '{"risks":[]}',
          candidates: [
            { content: { role: "model" as const, parts: [] }, finishReason: "MAX_TOKENS" },
          ],
          usageMetadata: {
            promptTokenCount: 10,
            candidatesTokenCount: 4096,
            thoughtsTokenCount: 120,
          },
          inferenceSource: "in_cloud",
        },
      })),
    };
    await d.tracedGenerate("agent", model, "scr");
    expect(d.getDebugSnapshot().traces[0]).toMatchObject({
      finishReason: "MAX_TOKENS",
      usage: { prompt: 10, output: 4096, thoughts: 120, estimated: false },
    });
  });

  it("runs P1-P4 sequentially with 120s timeout and records TTFT, finishReason, tokens, and tail", async () => {
    const d = await load("localhost");
    const seenTimeouts: number[] = [];
    const seenIds: string[] = [];
    const results = await d.runLatencyProbe(undefined, async (spec, opts) => {
      seenIds.push(spec.id);
      seenTimeouts.push(opts.timeout ?? 0);
      if (spec.id === "P2") {
        throw new Error("Simulated P2 failure");
      }
      return {
        stream: (async function* () {
          yield { text: () => '{"risks":' };
          yield {
            text: () =>
              '[{"clauseId":"C2","issueCode":"PERPETUAL_SURVIVAL","severity":"MEDIUM","evidence":"SCR","issue":"Perpetual."}]}',
            usageMetadata: {
              promptTokenCount: 50,
              candidatesTokenCount: 12,
              thoughtsTokenCount: 8,
              totalTokenCount: 70,
            },
          };
        })(),
        response: Promise.resolve({
          text: () =>
            '{"risks":[{"clauseId":"C2","issueCode":"PERPETUAL_SURVIVAL","severity":"MEDIUM","evidence":"SCR","issue":"Perpetual."}]}',
          candidates: [{ finishReason: "STOP" }],
        }),
      };
    });

    expect(seenIds).toEqual(["P1", "P2", "P3", "P4"]);
    expect(seenTimeouts).toEqual([120_000, 120_000, 120_000, 120_000]);
    expect(results).toHaveLength(4);
    expect(results[0]).toMatchObject({
      id: "P1",
      model: "gemini-3.5-flash-lite",
      status: "ok",
      finishReason: "STOP",
      outputTokens: 12,
      thoughtsTokens: 8,
    });
    expect(results[0].firstChunkMs).toBeGreaterThanOrEqual(0);
    expect(results[1]).toMatchObject({
      id: "P2",
      status: "error",
      error: "Simulated P2 failure",
    });
    expect(results[2]).toMatchObject({
      id: "P3",
      status: "ok",
      parseOk: true,
      riskCount: 1,
      invalidIdCount: 0,
    });
    expect(results[3]).toMatchObject({
      id: "P4",
      model: "gemini-4-hydrogen",
      status: "ok",
      parseOk: true,
      riskCount: 1,
      invalidIdCount: 0,
    });
    expect(d.getDebugSnapshot().traces).toHaveLength(4);
  });
});
