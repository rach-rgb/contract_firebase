import { COOKIE_VALUE_BUDGET, decodeHistory, encodeHistory } from "@/core/historyCodec";
import type { HistoryEntry } from "@/core/types";

/** The history lives in this one cookie in the browser. Nothing is sent to a store of ours. */
const COOKIE_NAME = "nda_history";
const MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

export const COOKIE_LIMIT_BYTES = 4096;

function readValue(): string | undefined {
  const prefix = `${COOKIE_NAME}=`;
  return document.cookie
    .split("; ")
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

export function loadHistory(): HistoryEntry[] {
  return decodeHistory(readValue());
}

/** Write the history and return what was actually kept after fitting the cookie size. */
export function saveHistory(entries: readonly HistoryEntry[]): HistoryEntry[] {
  const value = encodeHistory(entries);
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE_NAME}=${value}; Max-Age=${MAX_AGE_SECONDS}; Path=/; SameSite=Strict${secure}`;
  return decodeHistory(value);
}

/** Share of the cookie in use, 0 to 1. */
export function historyUsage(entries: readonly HistoryEntry[]): number {
  return Math.min(1, encodeHistory(entries).length / COOKIE_VALUE_BUDGET);
}
