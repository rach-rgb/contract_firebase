import type { Analysis, HistoryEntry, MaskResult } from "@/core/types";
import { bySeverity, countBySeverity } from "./severity";

/** Most analyses kept in the history. */
export const HISTORY_CAP = 8;
/** Max length of an entry title. */
export const TITLE_MAX = 60;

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

/** Newest first, replacing an entry with the same id. */
export function addEntry(entries: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...entries.filter((e) => e.id !== entry.id)];
}
