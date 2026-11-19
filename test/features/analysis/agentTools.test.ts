import { describe, expect, it, vi } from "vitest";
import { parseAskDeviceResponse } from "@/features/analysis/agentTools";

vi.mock("@/infra/firebase", () => ({ askDeviceModel: { generateContent: vi.fn() } }));

describe("parseAskDeviceResponse", () => {
  it("parses JSON answer and avoids NONE matching NO", () => {
    expect(parseAskDeviceResponse('{"answer":"YES"}')).toBe("YES");
    expect(parseAskDeviceResponse('{"answer":"NO"}')).toBe("NO");
    expect(parseAskDeviceResponse('{"clauseType":"OTHER","issueCode":"NONE"}')).toBe("UNCLEAR");
    expect(parseAskDeviceResponse("NONE")).toBe("UNCLEAR");
    expect(parseAskDeviceResponse("NO")).toBe("NO");
  });
});
