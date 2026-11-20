import { describe, expect, it, vi } from "vitest";
import type { Initializable } from "@/infra/modelCalls";

vi.mock("@/infra/firebase", () => ({
  maskModel: { initializeDeviceModel: vi.fn() },
  classifyModel: { initializeDeviceModel: vi.fn() },
  askDeviceModel: { initializeDeviceModel: vi.fn() },
}));

const { prepareOnDeviceModels } = await import("@/features/setup/prepareModels");

function makeModels() {
  return {
    mask: { initializeDeviceModel: vi.fn().mockResolvedValue(undefined) } as Initializable,
    classify: { initializeDeviceModel: vi.fn().mockResolvedValue(undefined) } as Initializable,
    askDevice: { initializeDeviceModel: vi.fn().mockResolvedValue(undefined) } as Initializable,
  };
}

describe("prepareOnDeviceModels", () => {
  it("waits until availability transitions from downloading to available before reporting 100%", async () => {
    const models = makeModels();
    const states = ["downloading", "downloading", "available"];
    const probe = {
      availability: vi.fn().mockImplementation(async () => states.shift() ?? "available"),
    };
    const progress: number[] = [];

    models.mask.initializeDeviceModel = vi.fn().mockImplementation(async (onProgress) => {
      // SDK returns immediately while download continues in the background.
      setTimeout(() => onProgress?.(0.5), 5);
      setTimeout(() => onProgress?.(1), 10);
    });

    await prepareOnDeviceModels({
      models,
      probe,
      pollIntervalMs: 10,
      onProgress: (p) => progress.push(p),
    });

    expect(probe.availability).toHaveBeenCalledTimes(3);
    expect(models.classify.initializeDeviceModel).toHaveBeenCalledOnce();
    expect(models.askDevice.initializeDeviceModel).toHaveBeenCalledOnce();
    // Never emits 1 before availability confirms "available"; final value is 1.
    expect(progress.slice(0, -1).every((p) => p < 1)).toBe(true);
    expect(progress[progress.length - 1]).toBe(1);
  });

  it("throws when availability becomes unavailable during download", async () => {
    const models = makeModels();
    const probe = {
      availability: vi
        .fn()
        .mockResolvedValueOnce("downloading")
        .mockResolvedValueOnce("unavailable"),
    };

    await expect(prepareOnDeviceModels({ models, probe, pollIntervalMs: 5 })).rejects.toThrow(
      "could not be prepared",
    );
    expect(models.classify.initializeDeviceModel).not.toHaveBeenCalled();
  });

  it("stops polling when aborted via signal", async () => {
    const models = makeModels();
    const controller = new AbortController();
    const probe = {
      availability: vi.fn().mockImplementation(async () => {
        controller.abort();
        return "downloading";
      }),
    };

    await expect(
      prepareOnDeviceModels({
        models,
        probe,
        pollIntervalMs: 5,
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});
