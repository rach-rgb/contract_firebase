import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GenerateContentRequest } from "firebase/ai";

const plugin = vi.hoisted(() => ({
  status: vi.fn(),
  download: vi.fn(),
  generate: vi.fn(),
  addListener: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  registerPlugin: (name: string) => (name === "OnDeviceModel" ? plugin : {}),
}));

import {
  buildNativePrompt,
  createNativeOnDeviceModel,
  nativeAvailability,
} from "@/infra/onDevice/native";
import { CLOUD_MODEL } from "@/infra/config";

const schema = { type: "object", properties: { answer: { type: "string" } } };
const params = { promptOptions: { responseConstraint: schema } };

beforeEach(() => {
  vi.clearAllMocks();
  plugin.addListener.mockResolvedValue({ remove: vi.fn() });
});

describe("nativeAvailability", () => {
  it.each([
    ["AVAILABLE", "available"],
    ["DOWNLOADABLE", "downloadable"],
    ["DOWNLOADING", "downloading"],
    ["UNAVAILABLE", "unavailable"],
  ])("maps %s to %s", async (status, expected) => {
    plugin.status.mockResolvedValue({ status });
    expect(await nativeAvailability()).toBe(expected);
  });
});

describe("buildNativePrompt", () => {
  it("puts the system prompt before the request text", () => {
    const withSystem = {
      createOptions: {
        initialPrompts: [
          { role: "system" as const, content: [{ type: "text" as const, value: "Rules" }] },
        ],
      },
    };
    const request: GenerateContentRequest = {
      contents: [{ role: "user", parts: [{ type: "text", text: "Clause" }] }],
    };
    expect(buildNativePrompt(withSystem, request)).toBe("Rules\n\nClause");
  });

  it("passes a plain string through", () => {
    expect(buildNativePrompt({}, "Clause")).toBe("Clause");
  });
});

describe("createNativeOnDeviceModel", () => {
  it("sends the prompt, model name and schema, and marks the result on-device", async () => {
    plugin.generate.mockResolvedValue({ text: '{"answer":"YES"}' });
    const res = await createNativeOnDeviceModel(params).generateContent("Q");
    expect(plugin.generate).toHaveBeenCalledWith({
      prompt: "Q",
      modelName: CLOUD_MODEL,
      responseSchema: JSON.stringify(schema),
    });
    expect(res.response.text()).toBe('{"answer":"YES"}');
    expect(res.response.inferenceSource).toBe("on_device");
  });

  it("rejects with a TimeoutError when the request outlives its timeout", async () => {
    plugin.generate.mockReturnValue(new Promise(() => {}));
    const call = createNativeOnDeviceModel(params).generateContent("Q", { timeout: 5 });
    await expect(call).rejects.toMatchObject({ name: "TimeoutError" });
  });

  it("downloads with progress when the model is downloadable", async () => {
    plugin.status.mockResolvedValue({ status: "DOWNLOADABLE" });
    plugin.download.mockResolvedValue(undefined);
    await createNativeOnDeviceModel(params).initializeDeviceModel(vi.fn());
    expect(plugin.addListener).toHaveBeenCalledWith("downloadProgress", expect.any(Function));
    expect(plugin.download).toHaveBeenCalledWith({ modelName: CLOUD_MODEL });
  });

  it("does not download when the model is already available", async () => {
    plugin.status.mockResolvedValue({ status: "AVAILABLE" });
    const onProgress = vi.fn();
    await createNativeOnDeviceModel(params).initializeDeviceModel(onProgress);
    expect(plugin.download).not.toHaveBeenCalled();
    expect(onProgress).toHaveBeenCalledWith(1);
  });

  it("throws when the phone can't run the model", async () => {
    plugin.status.mockResolvedValue({ status: "UNAVAILABLE" });
    await expect(createNativeOnDeviceModel(params).initializeDeviceModel()).rejects.toThrow(
      /can't run/,
    );
  });
});
