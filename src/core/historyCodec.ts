import type { Severity } from "@/core/enums";
import type { HistoryEntry, HistoryFinding } from "@/core/types";
import { HISTORY_CAP, TITLE_MAX } from "./historyEntry";
import { bySeverity } from "./severity";

/** Max length of the encoded history. Keeps the saved history small; the Home screen shows how much is left. */
export const HISTORY_VALUE_BUDGET = 3800;

const VERSION = "2";
const MIN_KEPT = 4;
const CODE: Record<Severity, string> = { HIGH: "H", MEDIUM: "M", LOW: "L" };
const FROM_CODE = new Map(Object.entries(CODE).map(([sev, code]) => [code, sev as Severity]));
/** From most to least detail: how much of each entry is kept when the cookie runs out of room. */
const LEVELS = [
  { findings: 5, text: 140 },
  { findings: 3, text: 100 },
  { findings: 1, text: 80 },
  { findings: 0, text: 60 },
];

type FindingTuple = [string, string, string, string];
type Tuple = [string, string, string, string, string, number, number[], FindingTuple[]];

/** Cut at the limit, marking the cut so a trimmed sentence does not read as complete. */
const clip = (s: string | undefined, max: number) => {
  const text = s ?? "";
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
};

function toTuple(e: HistoryEntry, level: (typeof LEVELS)[number]): Tuple {
  const findings = bySeverity(e.findings)
    .slice(0, level.findings)
    .map(
      (f): FindingTuple => [
        CODE[f.severity],
        clip(f.clauseRef, 40),
        clip(f.issue, level.text),
        clip(f.suggestion, level.text),
      ],
    );
  return [
    e.id,
    clip(e.title, TITLE_MAX),
    e.contractType,
    e.date,
    e.source === "cloud" ? (e.inferenceSource === "ON_DEVICE" ? "n" : "c") : "d",
    e.maskCount,
    [e.counts.HIGH, e.counts.MEDIUM, e.counts.LOW],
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
      if (value.length <= HISTORY_VALUE_BUDGET) return value;
    }
  }
  // Last resort: the bare minimum, dropping entries until it fits.
  const last = LEVELS[LEVELS.length - 1];
  for (let n = keepAtLeast - 1; n >= 0; n--) {
    const value = encode(newest.slice(0, n).map((e) => toTuple(e, last)));
    if (value.length <= HISTORY_VALUE_BUDGET) return value;
  }
  return encode([]);
}

const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function fromTuple(t: unknown): HistoryEntry | null {
  if (!Array.isArray(t) || t.length !== 8) return null;
  const [id, title, contractType, date, src, maskCount, counts, findings] = t;
  if (![id, title, contractType, date, src].every(isStr)) return null;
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
    source: src === "d" ? "on-device" : "cloud",
    ...(src === "n" ? { inferenceSource: "ON_DEVICE" as const } : {}),
    maskCount,
    counts: { HIGH: counts[0], MEDIUM: counts[1], LOW: counts[2] },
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
