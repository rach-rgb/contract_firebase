import { describe, expect, it } from "vitest";
import reviewSchema from "../../shared/schemas/review.json";
import classifySchema from "../../shared/schemas/classify.json";
import tools from "../../shared/tools.json";
import { CONFIDENCES, NO_SEVERITY, SEVERITIES } from "@/core/enums";

describe("shared JSON schemas list the same values as core/enums", () => {
  const classifyItem = classifySchema.properties.clauses.items.properties;

  it("severity", () => {
    expect(reviewSchema.properties.risks.items.properties.severity.enum).toEqual([...SEVERITIES]);
    expect(tools.submit_review.parameters.properties.risks.items.properties.severity.enum).toEqual([
      ...SEVERITIES,
    ]);
    expect(classifyItem.severity.enum).toEqual([...SEVERITIES, NO_SEVERITY]);
  });

  it("confidence", () => {
    expect(classifyItem.confidence.enum).toEqual([...CONFIDENCES]);
  });
});
