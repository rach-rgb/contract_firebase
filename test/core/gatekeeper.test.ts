import { describe, expect, it } from "vitest";
import { createCanary, guardOutboundText } from "@/core/gatekeeper";

describe("gatekeeper", () => {
  it("blocks immediately when synthetic canary token appears in payload", () => {
    const canary = createCanary();
    const res = guardOutboundText(`Leaked ${canary} here`, [], canary);
    expect(res.allowed).toBe(false);
    expect(res.canaryHits).toBe(1);
    expect(res.bytesSent).toBe(0);
  });

  it("re-masks leaked secrets, emails, org suffixes, and 4+ digit numbers while keeping placeholders and standalone years", () => {
    const canary = createCanary();
    const input =
      "[PARTY_1] signed with Orbit Labs Inc. via admin@orbit.com on account 110-123-456789 in 2026 (ref 2026-0091).";
    const res = guardOutboundText(input, ["John Park"], canary);

    expect(res.allowed).toBe(true);
    expect(res.canaryHits).toBe(0);
    expect(res.safeText).toContain("[PARTY_1]");
    expect(res.safeText).not.toContain("Orbit Labs Inc.");
    expect(res.safeText).not.toContain("admin@orbit.com");
    expect(res.safeText).not.toContain("110-123-456789");
    expect(res.safeText).not.toContain("2026-0091");
    expect(res.safeText).toContain("in 2026");
    expect(res.redactedCount).toBeGreaterThanOrEqual(4);
  });

  it("re-masks known secret strings even without org suffix", () => {
    const canary = createCanary();
    const res = guardOutboundText("Secret meeting with Minji Kim.", ["Minji Kim"], canary);
    expect(res.allowed).toBe(true);
    expect(res.safeText).toBe("Secret meeting with [REDACTED].");
    expect(res.redactedCount).toBe(1);
  });

  it("blocks payloads exceeding maxBytes", () => {
    const canary = createCanary();
    const big = "a".repeat(5000);
    const res = guardOutboundText(big, [], canary, 4096);
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain("4096");
  });
});
