import type { Analysis, HistoryEntry, HistoryFinding, MaskResult, Severity } from "@/core/types";

/** Most analyses kept in the history. */
export const HISTORY_CAP = 8;
/** Max length of the encoded cookie value. A cookie holds 4096 bytes including its name. */
export const COOKIE_VALUE_BUDGET = 3800;

const VERSION = "1";
const MIN_KEPT = 4;
const TITLE_MAX = 60;
const SEVERITY_ORDER: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
const CODE: Record<Severity, string> = { HIGH: "H", MEDIUM: "M", LOW: "L" };
const FROM_CODE = new Map(Object.entries(CODE).map(([sev, code]) => [code, sev as Severity]));
/** From most to least detail: how much of each entry is kept when the cookie runs out of room. */
const LEVELS = [
  { findings: 5, summary: 300, text: 140 },
  { findings: 3, summary: 200, text: 100 },
  { findings: 1, summary: 120, text: 80 },
  { findings: 0, summary: 80, text: 60 },
];

/** Highest severity first; items of equal severity keep their order. */
export function bySeverity<T extends { severity: Severity }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export function countBySeverity(
  risks: readonly { severity: Severity }[],
): Record<Severity, number> {
  const counts = { HIGH: 0, MEDIUM: 0, LOW: 0 };
  for (const r of risks) counts[r.severity]++;
  return counts;
}

export const totalFindings = (entry: HistoryEntry) =>
  entry.counts.HIGH + entry.counts.MEDIUM + entry.counts.LOW;

/**
 * A file name can carry party names. Replace any word that is part of a masked value with that
 * value's placeholder, so the title is safe to keep in a cookie.
 */
export function maskTitle(fileName: string, map: ReadonlyMap<string, string>): string {
  const wordToPlaceholder = new Map<string, string>();
  for (const [placeholder, original] of map) {
    for (const word of original.split(/[^\p{L}\p{N}]+/u)) {
      if (word.length >= 3 && !wordToPlaceholder.has(word.toLowerCase()))
        wordToPlaceholder.set(word.toLowerCase(), placeholder);
    }
  }
  const base = fileName.replace(/\.[A-Za-z0-9]{1,5}$/, "").trim();
  const masked = base.replace(
    /[\p{L}\p{N}]{3,}/gu,
    (word) => wordToPlaceholder.get(word.toLowerCase()) ?? word,
  );
  return (masked || "Untitled contract").slice(0, TITLE_MAX);
}

export interface EntryMeta {
  id: string;
  fileName: string;
  contractType: string;
  date: string;
}

export function buildEntry(analysis: Analysis, masked: MaskResult, meta: EntryMeta): HistoryEntry {
  return {
    id: meta.id,
    title: maskTitle(meta.fileName, masked.map),
    contractType: meta.contractType,
    date: meta.date,
    source: analysis.source,
    maskCount: masked.map.size,
    counts: countBySeverity(analysis.risks),
    summary: analysis.summary,
    findings: bySeverity(analysis.risks).map(({ severity, clauseRef, issue, suggestion }) => ({
      severity,
      clauseRef,
      issue,
      suggestion,
    })),
  };
}

// ---- cookie encoding ----

type FindingTuple = [string, string, string, string];
type Tuple = [string, string, string, string, string, number, number[], string, FindingTuple[]];

/** Cut at the limit, marking the cut so a trimmed sentence does not read as complete. */
const clip = (s: string | undefined, max: number) => {
  const text = s ?? "";
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
};

function toTuple(e: HistoryEntry, level: (typeof LEVELS)[number]): Tuple {
  const findings = bySeverity(e.findings)
    .slice(0, level.findings)
    .map((f): FindingTuple => [
      CODE[f.severity],
      clip(f.clauseRef, 40),
      clip(f.issue, level.text),
      clip(f.suggestion, level.text),
    ]);
  return [
    e.id,
    clip(e.title, TITLE_MAX),
    e.contractType,
    e.date,
    e.source === "cloud" ? "c" : "d",
    e.maskCount,
    [e.counts.HIGH, e.counts.MEDIUM, e.counts.LOW],
    clip(e.summary, level.summary),
    findings,
  ];
}

const encode = (tuples: Tuple[]) => VERSION + encodeURIComponent(JSON.stringify(tuples));

/**
 * Encode the newest entries so the value fits the cookie budget. Detail is trimmed first and the
 * oldest entries are dropped only when trimming is not enough.
 */
export function encodeHistory(entries: readonly HistoryEntry[]): string {
  const newest = entries.slice(0, HISTORY_CAP);
  const keepAtLeast = Math.min(MIN_KEPT, newest.length);
  for (const level of LEVELS) {
    for (let n = newest.length; n >= keepAtLeast; n--) {
      const value = encode(newest.slice(0, n).map((e) => toTuple(e, level)));
      if (value.length <= COOKIE_VALUE_BUDGET) return value;
    }
  }
  // Last resort: the bare minimum, dropping entries until it fits.
  const last = LEVELS[LEVELS.length - 1];
  for (let n = keepAtLeast - 1; n >= 0; n--) {
    const value = encode(newest.slice(0, n).map((e) => toTuple(e, last)));
    if (value.length <= COOKIE_VALUE_BUDGET) return value;
  }
  return encode([]);
}

const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function fromTuple(t: unknown): HistoryEntry | null {
  if (!Array.isArray(t) || t.length !== 9) return null;
  const [id, title, contractType, date, src, maskCount, counts, summary, findings] = t;
  if (![id, title, contractType, date, src, summary].every(isStr)) return null;
  if (!isNum(maskCount) || !Array.isArray(counts) || counts.length !== 3) return null;
  if (!counts.every(isNum) || !Array.isArray(findings)) return null;
  const parsed: HistoryFinding[] = [];
  for (const f of findings) {
    if (!Array.isArray(f) || f.length !== 4 || !f.every(isStr)) return null;
    const severity = FROM_CODE.get(f[0]);
    if (!severity) return null;
    parsed.push({
      severity,
      clauseRef: f[1] || undefined,
      issue: f[2],
      suggestion: f[3] || undefined,
    });
  }
  return {
    id,
    title,
    contractType,
    date,
    source: src === "c" ? "cloud" : "on-device",
    maskCount,
    counts: { HIGH: counts[0], MEDIUM: counts[1], LOW: counts[2] },
    summary,
    findings: parsed,
  };
}

/** Decode a cookie value. Anything unreadable gives an empty history. */
export function decodeHistory(value: string | undefined): HistoryEntry[] {
  if (!value || !value.startsWith(VERSION)) return [];
  try {
    const raw: unknown = JSON.parse(decodeURIComponent(value.slice(VERSION.length)));
    if (!Array.isArray(raw)) return [];
    return raw.map(fromTuple).filter((e): e is HistoryEntry => e !== null);
  } catch {
    return [];
  }
}

/** Newest first, replacing an entry with the same id. */
export function addEntry(entries: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...entries.filter((e) => e.id !== entry.id)];
}
