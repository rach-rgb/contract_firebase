import { HISTORY_VALUE_BUDGET, decodeHistory, encodeHistory } from "@/core/historyCodec";
import type { HistoryEntry } from "@/core/types";

/**
 * The history lives in localStorage in this browser. Unlike a cookie, localStorage is never sent
 * with requests, so even the masked results stay on this device.
 */
const STORAGE_KEY = "contract_history";
/** Where the history used to live. A cookie goes to the server with every request. */
const OLD_COOKIE = "nda_history";

function readOldCookie(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const prefix = `${OLD_COOKIE}=`;
  return document.cookie
    .split("; ")
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

/** Move a history saved by an older version out of its cookie, then delete the cookie. */
function moveOldCookie(): void {
  const old = readOldCookie();
  if (old === undefined) return;
  if (!readValue()) writeValue(old);
  document.cookie = `${OLD_COOKIE}=; Max-Age=0; Path=/; SameSite=Strict`;
}

function readValue(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // storage blocked (private mode, site data off): no history
  }
}

function writeValue(value: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Storage blocked or full: the history simply is not kept.
  }
}

export function loadHistory(): HistoryEntry[] {
  moveOldCookie();
  return decodeHistory(readValue() ?? undefined);
}

/** Write the history and return what was actually kept after fitting the size budget. */
export function saveHistory(entries: readonly HistoryEntry[]): HistoryEntry[] {
  const value = encodeHistory(entries);
  writeValue(value);
  return decodeHistory(value);
}

/** Share of the history storage in use, 0 to 1. */
export function historyUsage(entries: readonly HistoryEntry[]): number {
  return Math.min(1, encodeHistory(entries).length / HISTORY_VALUE_BUDGET);
}
