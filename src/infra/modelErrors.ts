import type { CloudFallbackReason } from "@/core/types";

interface SdkErrorShape {
  code?: string;
  status?: number;
  name?: string;
  customErrorData?: { status?: number; statusText?: string };
}

function extractErrorMeta(err: unknown): { status?: number; code?: string; name?: string } {
  if (!err || typeof err !== "object") return {};
  const e = err as SdkErrorShape;
  const status = e.customErrorData?.status ?? e.status;
  const code = typeof e.code === "string" ? e.code.toLowerCase() : undefined;
  const name = typeof e.name === "string" ? e.name : undefined;
  return { status, code, name };
}

/** Detect HTTP 429 quota/rate-limit errors via SDK status/code first, then message text. */
export function isQuotaError(err: unknown): boolean {
  const { status, code } = extractErrorMeta(err);
  if (status === 429) return true;
  if (code && (code.includes("quota") || code.includes("resource-exhausted"))) return true;
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    /\b429\b/.test(msg) ||
    msg.includes("quota") ||
    msg.includes("rate-limit") ||
    msg.includes("rate limit")
  );
}

/** Detect client or server timeout errors via SDK error name/status/code first, then message text. */
export function isTimeoutError(err: unknown): boolean {
  const { status, code, name } = extractErrorMeta(err);
  if (name === "AbortError" || name === "TimeoutError") return true;
  if (status === 408 || status === 504) return true;
  if (code && (code.includes("timeout") || code.includes("deadline-exceeded"))) return true;
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes("timeout has expired") ||
    msg.includes("timed out") ||
    msg.includes("deadline exceeded")
  );
}

/** Map a cloud failure to a user-facing fallback reason. */
export function classifyFallbackReason(err: unknown): CloudFallbackReason {
  if (isQuotaError(err)) return "quota";
  if (isTimeoutError(err)) return "timeout";
  return "error";
}

/** Retry only transient 503/server-deadline/network errors; never retry 400/403/429 or client timeout. */
export function isRetryableAgentError(err: unknown): boolean {
  if (isQuotaError(err) || isTimeoutError(err)) return false;
  const { status, code } = extractErrorMeta(err);
  if (status !== undefined) {
    if (status === 500 || status === 502 || status === 503) return true;
    if (status >= 400 && status < 500) return false;
  }
  if (code !== undefined) {
    if (
      code === "fetch-error" ||
      code.endsWith("/fetch-error") ||
      code === "unavailable" ||
      code.endsWith("/unavailable")
    ) {
      return true;
    }
    if (
      code.includes("invalid-argument") ||
      code.includes("permission-denied") ||
      code.includes("unauthenticated") ||
      code.includes("not-found") ||
      code.includes("app-check")
    ) {
      return false;
    }
  }
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (/\b(400|401|403|404)\b/.test(msg)) return false;
  return (
    msg.includes("503") ||
    msg.includes("deadline") ||
    msg.includes("unavailable") ||
    msg.includes("fetch-error") ||
    msg.includes("network")
  );
}
