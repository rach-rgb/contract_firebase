import type { Confidence, ScrSeverity } from "@/core/enums";
import { isInjected } from "@/core/recognize/flags";
import { FORMAT_CHARS } from "@/core/recognize/invisible";

export interface Clause {
  clauseId: string;
  heading: string;
  text: string;
  injectionFlag: boolean;
}

/**
 * One SCR row: a clause and one finding about it. A clause with several issues has several rows
 * with the same clauseId; a clause with none has one row whose issueCode is "NONE".
 */
export interface ScrClause {
  clauseId: string;
  heading: string;
  clauseType: string;
  issueCode: string;
  severity: ScrSeverity;
  confidence: Confidence;
  injectionFlag: boolean;
}

const HEADING_RE =
  /^(?:(?:Article|Section|Clause)\s+\d+(?:\.\d+)*\.?|(?:\d+(?:\.\d+)*|[A-Z])\.)\s+\S+/i;
// More numbering styles seen in real NDAs: "2.1 The", "1) Proprietary", "(2) The", "1 - As",
// "II. PURPOSE", "ARTICLE IV". Case-sensitive: the next word must start with a capital, so a
// wrapped line such as "2.5 million shares" stays body text.
const NUMBERED_HEADING_RE =
  /^(?:\d+(?:\.\d+)+|\d{1,2}\)|\(\d{1,2}\)|\d{1,2}\s+[-–]|[IVX]{1,6}\.|(?:ARTICLE|Article|SECTION|Section)\s+[IVX]{1,6}\.?)\s+["“(]?[A-Z]/;
const isHeading = (line: string) => HEADING_RE.test(line) || NUMBERED_HEADING_RE.test(line);

/**
 * Longest clause text (UTF-8 bytes) kept in one piece. The Gatekeeper sends at most 4,096 bytes
 * per clause, and masking can make text a little longer.
 */
export const MAX_CLAUSE_BYTES = 3000;
// Where a long clause may be cut: at a line break, or after a sentence ending in a lowercase word
// of 3+ letters ("days." but not "St.", "Inc." or "U.S."). The cut goes after the match.
const CUT_RE = /\n|(?<=\b[a-z]{3,}[.;:]["”]?)[^\S\n]+(?=["“(]?[A-Z])/g;
const utf8 = new TextEncoder();
const byteLength = (s: string) => utf8.encode(s).length;

/** clauseId of SCR rows about the whole document (a protection no clause provides). */
export const DOC_CLAUSE_ID = "DOC";

/** Number of distinct clauses in SCR rows (a clause can have several rows; DOC is not a clause). */
export const countClauses = (rows: readonly ScrClause[]): number =>
  new Set(rows.map((r) => r.clauseId).filter((id) => id !== DOC_CLAUSE_ID)).size;

// Fewer numbered clauses than this means the contract probably names its sections without numbers.
const MIN_NUMBERED_CLAUSES = 3;
// A heading without a number: a short title line right above a paragraph ("No Solicitation").
const PLAIN_HEADING_MAX_CHARS = 80;
const PLAIN_HEADING_MAX_WORDS = 8;
const PLAIN_HEADING_BODY_MIN_CHARS = 80;
const TITLE_MINOR_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "in",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
]);
const BULLET_START_RE = /^[•·*–—-]/;
const PLAIN_HEADING_BAD_RE = /[\d@]|[.,;:!?)]$/;

/** A title-cased or all-caps short line, e.g. "Use of Confidential Information". */
function isPlainHeading(line: string, next: string | undefined): boolean {
  if (line.length === 0 || line.length > PLAIN_HEADING_MAX_CHARS) return false;
  if (BULLET_START_RE.test(line) || PLAIN_HEADING_BAD_RE.test(line)) return false;
  if (!next || next.length < PLAIN_HEADING_BODY_MIN_CHARS) return false;
  const words = line.split(/\s+/);
  if (words.length > PLAIN_HEADING_MAX_WORDS) return false;
  return words.every(
    (w, i) => /^[A-Z]/.test(w) || (i > 0 && TITLE_MINOR_WORDS.has(w.toLowerCase())),
  );
}

type HeadingTest = (trimmed: readonly string[], i: number) => boolean;

const numberedHeadingAt: HeadingTest = (trimmed, i) => isHeading(trimmed[i]);
const anyHeadingAt: HeadingTest = (trimmed, i) =>
  isHeading(trimmed[i]) || isPlainHeading(trimmed[i], trimmed.slice(i + 1).find(Boolean));

function splitByHeadings(lines: readonly string[], isHeadingAt: HeadingTest): Clause[] {
  // Invisible characters at the line start must not hide a heading.
  const trimmed = lines.map((line) => line.replace(FORMAT_CHARS, "").trim());
  const clauses: Clause[] = [];
  let currentHeading = "Preamble";
  let currentLines: string[] = [];

  const flush = () => {
    const body = currentLines.join("\n").trim();
    if (!body) return;
    const id = `C${clauses.length + 1}`;
    clauses.push({
      clauseId: id,
      heading: currentHeading,
      text: body,
      injectionFlag: isInjected(body),
    });
  };

  lines.forEach((line, i) => {
    if (isHeadingAt(trimmed, i)) {
      flush();
      currentHeading = trimmed[i].slice(0, 80);
      currentLines = [line];
    } else {
      currentLines.push(line);
    }
  });
  flush();
  return clauses;
}

const hasOversizedClause = (clauses: readonly Clause[]) =>
  clauses.some((c) => byteLength(c.text) > MAX_CLAUSE_BYTES);

/**
 * Split contract text into numbered/headed clauses. A contract that names its sections without
 * numbers ("No Solicitation") would stay one clause, so when numbered headings give too few
 * clauses or leave a clause too long, short title lines above a paragraph count as headings too.
 */
export function splitClauses(text: string): Clause[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let clauses = splitByHeadings(lines, numberedHeadingAt);
  if (clauses.length < MIN_NUMBERED_CLAUSES || hasOversizedClause(clauses)) {
    const withPlain = splitByHeadings(lines, anyHeadingAt);
    if (withPlain.length > clauses.length) clauses = withPlain;
  }

  if (clauses.length === 0 && text.trim()) {
    clauses.push({
      clauseId: "C1",
      heading: "Document",
      text: text.trim(),
      injectionFlag: isInjected(text),
    });
  }
  return clauses;
}

/** Start/end of every occurrence of each string in `text`. */
function occurrences(text: string, strings: readonly string[]): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const s of strings) {
    for (let at = text.indexOf(s); at !== -1; at = text.indexOf(s, at + 1)) {
      ranges.push([at, at + s.length]);
    }
  }
  return ranges;
}

/** Cut `text` into pieces of at most `maxBytes` where possible, never inside a kept range. */
function cutText(text: string, keep: Array<[number, number]>, maxBytes: number): string[] {
  if (byteLength(text) <= maxBytes) return [text];
  const cuts = [...text.matchAll(CUT_RE)]
    .map((m) => m.index + m[0].length)
    .filter((c) => c < text.length && !keep.some(([s, e]) => s < c && c < e));
  const parts: string[] = [];
  let start = 0;
  let best = -1; // furthest cut so far that keeps text.slice(start, best) within maxBytes
  for (const c of [...cuts, text.length]) {
    if (byteLength(text.slice(start, c)) <= maxBytes) {
      best = c;
      continue;
    }
    if (best > start) {
      parts.push(text.slice(start, best));
      start = best;
    }
    if (byteLength(text.slice(start, c)) > maxBytes) {
      // No cut fits: this piece stays longer than maxBytes rather than splitting a sentence.
      parts.push(text.slice(start, c));
      start = c;
      best = -1;
    } else {
      best = c;
    }
  }
  if (start < text.length) parts.push(text.slice(start));
  return parts;
}

/**
 * Cut clauses longer than `maxBytes` into parts and renumber all clauses. A cut never falls inside
 * one of the `keepTogether` strings (the original values of the mask map), because applyMaskMap
 * masks each part on its own and a split value would leave its halves unmasked.
 */
export function splitLongClauses(
  clauses: readonly Clause[],
  keepTogether: Iterable<string> = [],
  maxBytes = MAX_CLAUSE_BYTES,
): Clause[] {
  const originals = [...keepTogether].filter((s) => s.trim().length > 0);
  const out: Clause[] = [];
  for (const clause of clauses) {
    const parts = cutText(clause.text, occurrences(clause.text, originals), maxBytes)
      .map((p) => p.trim())
      .filter(Boolean);
    parts.forEach((text, i) => {
      const whole = parts.length === 1;
      out.push({
        clauseId: `C${out.length + 1}`,
        heading: i === 0 ? clause.heading : `${clause.heading.slice(0, 68)} (part ${i + 1})`,
        text,
        injectionFlag: whole ? clause.injectionFlag : isInjected(text),
      });
    });
  }
  return out;
}
