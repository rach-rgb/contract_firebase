import { describe, expect, it } from "vitest";
import { isQuotaError, isRetryableAgentError, isTimeoutError } from "@/infra/modelErrors";

describe("isRetryableAgentError", () => {
  it("retries 503/server-deadline/network errors but never 400/403/429 or client timeout", () => {
    expect(isRetryableAgentError(new Error("[503 ] Deadline expired (AI/fetch-error)"))).toBe(true);
    expect(isRetryableAgentError(new Error("Timeout has expired."))).toBe(false);
    expect(isRetryableAgentError(new Error("403 App Check token invalid"))).toBe(false);
    expect(isRetryableAgentError(new Error("429 Quota exceeded"))).toBe(false);
    expect(isRetryableAgentError(new Error("400 Bad request"))).toBe(false);
  });

  it("classifies SDK AIError objects by status, code, and error name before message text", () => {
    expect(isQuotaError({ message: "error", customErrorData: { status: 429 } })).toBe(true);
    expect(isQuotaError({ message: "error", code: "AI/quota-exceeded" })).toBe(true);
    expect(isTimeoutError(Object.assign(new Error("aborted"), { name: "AbortError" }))).toBe(true);
    expect(isTimeoutError({ message: "error", customErrorData: { status: 504 } })).toBe(true);
    expect(isRetryableAgentError({ message: "opaque", customErrorData: { status: 503 } })).toBe(
      true,
    );
    expect(isRetryableAgentError({ message: "opaque", code: "AI/fetch-error" })).toBe(true);
    expect(isRetryableAgentError({ message: "opaque", customErrorData: { status: 403 } })).toBe(
      false,
    );
    expect(isRetryableAgentError({ message: "opaque", code: "AI/app-check-failed" })).toBe(false);
  });
});
