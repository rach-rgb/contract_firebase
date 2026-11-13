import { beforeEach, describe, expect, it, vi } from "vitest";

const { cloud, device } = vi.hoisted(() => ({ cloud: vi.fn(), device: vi.fn() }));
vi.mock("../../src/lib/firebase", () => ({
  cloudModel: { generateContent: cloud },
  fallbackModel: { generateContent: device },
}));

const { analyze } = await import("../../src/lib/analyze");

const reply = (obj: unknown) => ({ response: { text: () => JSON.stringify(obj) } });

describe("analyze", () => {
  beforeEach(() => {
    cloud.mockReset();
    device.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("returns the cloud result, sorted, without touching the on-device model", async () => {
    cloud.mockResolvedValue(
      reply({
        summary: "cloud",
        risks: [
          { severity: "LOW", issue: "a" },
          { severity: "HIGH", issue: "b" },
        ],
      }),
    );
    const out = await analyze("[PARTY_1] text");
    expect(out.source).toBe("cloud");
    expect(out.risks.map((r) => r.issue)).toEqual(["b", "a"]);
    expect(device).not.toHaveBeenCalled();
  });

  it("falls back to on-device when the cloud call fails", async () => {
    cloud.mockRejectedValue(new Error("503"));
    device.mockResolvedValue(
      reply({ summary: "local", risks: [{ severity: "HIGH", issue: "x" }] }),
    );
    const onFallback = vi.fn();
    const onProgress = vi.fn();
    const out = await analyze("short text", onFallback, onProgress);
    expect(onFallback).toHaveBeenCalledOnce();
    expect(out).toMatchObject({ source: "on-device", summary: "local" });
    expect(out.risks[0].clauseRef).toBe("Part 1");
    expect(onProgress).toHaveBeenLastCalledWith(1, 1);
  });

  it("falls back when the cloud response is malformed", async () => {
    cloud.mockResolvedValue({ response: { text: () => "{}" } });
    device.mockResolvedValue(reply({ summary: "local", risks: [] }));
    expect((await analyze("t")).source).toBe("on-device");
  });
});
