import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeHistory } from "@/core/historyCodec";
import type { HistoryEntry } from "@/core/types";
import { loadHistory, saveHistory } from "@/infra/historyStore";

const entry = (id: string): HistoryEntry => ({
  id,
  title: "[PARTY_1] NDA",
  contractType: "nda",
  date: "2026-11-19",
  source: "cloud",
  maskCount: 3,
  counts: { HIGH: 1, MEDIUM: 0, LOW: 0 },
  findings: [{ severity: "HIGH", clauseRef: "1. Amendment", issue: "One-sided change." }],
});

function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

let cookie = "";
let storage: ReturnType<typeof fakeStorage>;

beforeEach(() => {
  cookie = "";
  storage = fakeStorage();
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("document", {
    get cookie() {
      return cookie;
    },
    set cookie(v: string) {
      // Enough of a cookie jar for one cookie: Max-Age=0 deletes it.
      cookie = /Max-Age=0/.test(v) ? "" : v.split(";")[0];
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("historyStore", () => {
  it("keeps the history in localStorage, never in a cookie", () => {
    saveHistory([entry("a")]);
    expect(loadHistory().map((e) => e.id)).toEqual(["a"]);
    expect(storage.data.size).toBe(1);
    expect(cookie).toBe("");
  });

  it("moves a history saved by an older version out of its cookie, then deletes the cookie", () => {
    cookie = `nda_history=${encodeHistory([entry("old")])}`;
    expect(loadHistory().map((e) => e.id)).toEqual(["old"]);
    expect(cookie).toBe("");
    expect(loadHistory().map((e) => e.id)).toEqual(["old"]);
  });

  it("works without history when storage is blocked", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    });
    expect(saveHistory([entry("a")]).map((e) => e.id)).toEqual(["a"]);
    expect(loadHistory()).toEqual([]);
  });
});
