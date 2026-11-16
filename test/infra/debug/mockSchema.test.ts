import { describe, expect, it } from "vitest";
import analysisSchema from "../../../shared/schemas/analysis.json";
import askDeviceSchema from "../../../shared/schemas/askDevice.json";
import classifySchema from "../../../shared/schemas/classify.json";
import fallbackSchema from "../../../shared/schemas/fallback.json";
import maskSchema from "../../../shared/schemas/mask.json";
import tools from "../../../shared/tools.json";
import { mockResponse } from "@/infra/debug/mock";
import type { CallLabel } from "@/infra/modelCalls";

interface Schema {
  type?: string;
  enum?: string[];
  required?: string[];
  properties?: Record<string, Schema>;
  items?: Schema;
}

/** Minimal check for the schema features the shared schemas use: type, enum, required, items. */
function violations(value: unknown, schema: Schema, path = "$"): string[] {
  if (schema.enum && !schema.enum.includes(value as string)) return [`${path}: not in enum`];
  if (schema.type === "string") return typeof value === "string" ? [] : [`${path}: not a string`];
  if (schema.type === "array") {
    if (!Array.isArray(value)) return [`${path}: not an array`];
    return value.flatMap((v, i) => violations(v, schema.items ?? {}, `${path}[${i}]`));
  }
  if (schema.type === "object") {
    if (!value || typeof value !== "object") return [`${path}: not an object`];
    const obj = value as Record<string, unknown>;
    const missing = (schema.required ?? [])
      .filter((k) => !(k in obj))
      .map((k) => `${path}.${k}: missing`);
    const nested = Object.entries(schema.properties ?? {}).flatMap(([k, s]) =>
      k in obj ? violations(obj[k], s, `${path}.${k}`) : [],
    );
    return [...missing, ...nested];
  }
  return [];
}

const output = (label: CallLabel) => JSON.parse(mockResponse(label).text);

describe("debug mocks match the shared schemas", () => {
  it.each([
    ["mask", maskSchema],
    ["classify", classifySchema],
    ["ask_device", askDeviceSchema],
    ["cloud", analysisSchema],
    ["fallback", fallbackSchema],
  ] as [CallLabel, Schema][])("%s", (label, schema) => {
    expect(violations(output(label), schema)).toEqual([]);
  });

  it("agent calls submit_review with the declared arguments", () => {
    const { functionCall } = output("agent");
    expect(functionCall.name).toBe("submit_review");
    expect(violations(functionCall.args, tools.submit_review.parameters as Schema)).toEqual([]);
  });
});
