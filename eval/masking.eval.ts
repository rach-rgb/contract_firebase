import { describe, expect, it } from "vitest";
import { chunkText } from "@/core/chunk";
import { guardOutboundText } from "@/core/gatekeeper";
import { Masker, maskByRegex, regexMask } from "@/features/masking/regexMask";
import { CHUNK_MAX_CHARS } from "@/infra/config";
import {
  allDocumentIds,
  cuadSplit,
  loadSourceText,
  sourceChecksums,
  type CuadDocument,
} from "./datasets/documents";
import { loadSavedResult, saveResult } from "./results";

const TASK = "masking";
const UPDATE = import.meta.env.MODE === "eval-update";
const CANARY = "CanaryCorp_000000";

// Suffixed company names in CUAD Parties labels (drops role words such as "Company", "Distributor",
// "The seller:", and multi-line or parenthetical excerpts).
const SUFFIXED_PARTY_RE =
  /\b(?:Inc|Incorporated|LLC|L\.L\.C|Ltd|Limited|Corp|Corporation|GmbH)\.?$/i;
const SINGLE_PLACEHOLDER_RE = /^\[(?:[A-Z]+_\d+|PARTY_REDACTED|REDACTED)\]$/;

// Benign numbers in contract text that should not be mistaken for secrets.
const YEAR_SPAN_RE = /(?<![\d-])(?:19|20)\d{2}\b(?![-–]\d)/g;
const SECTION_SPAN_RE =
  /\b(?:Section|Sec\.|Article|Art\.|Clause|Rule|§+|U\.S\.C\.|USC|CFR|C\.F\.R\.)\s+\d{4,}\b/gi;
const ISO_SPAN_RE = /\bISO(?:\/IEC)?\s*[-:]?\s*\d{4,}\b/gi;

const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 1e4) / 1e4);
const countOcc = (hay: string, needle: string) => (needle ? hay.split(needle).length - 1 : 0);

function filterSuffixedParties(parties: string[]): string[] {
  return parties.filter((t) => t.length <= 80 && !/[:\n()]/.test(t) && SUFFIXED_PARTY_RE.test(t));
}

function runSafetyNet(text: string): string {
  const { maskedText, map } = maskByRegex(text);
  return guardOutboundText(maskedText, map.values(), CANARY, Infinity).safeText;
}

/**
 * The rules alone, without alias propagation. Aliases hide a party's short name in the text before
 * it on purpose ("If to Conformis" when "Conformis, Inc." follows), which is not a rule eating
 * the words before a name, so the swallow check leaves them out.
 */
function runRulesOnly(text: string): string {
  const masker = new Masker();
  return guardOutboundText(regexMask(text, masker), masker.map.values(), CANARY, Infinity).safeText;
}

function swallowsPrecedingWords(text: string, party: string): boolean {
  let pos = 0;
  while ((pos = text.indexOf(party, pos)) !== -1) {
    if (pos > 0) {
      const prefix = text.slice(Math.max(0, pos - 60), pos);
      const beforeAlone = runRulesOnly(prefix);
      const together = runRulesOnly(prefix + party);
      if (!together.startsWith(beforeAlone)) return true;
    }
    pos += party.length;
  }
  return false;
}

function measureParties(docs: CuadDocument[]) {
  let parties = 0;
  let leakedInDoc = 0;
  let fullyMasked = 0;
  let restorable = 0;
  let swallowedBeforeParty = 0;
  let splitAcrossChunks = 0;

  for (const d of docs) {
    const { maskedText, map } = maskByRegex(d.text);
    const safeText = guardOutboundText(maskedText, map.values(), CANARY, Infinity).safeText;
    const restorableValues = new Set(map.values());
    const chunks = chunkText(d.text, CHUNK_MAX_CHARS);
    const joinedChunks = chunks.join("\n\n");

    for (const p of filterSuffixedParties(d.parties)) {
      parties++;
      if (safeText.includes(p)) leakedInDoc++;
      if (SINGLE_PLACEHOLDER_RE.test(runSafetyNet(p))) fullyMasked++;
      if (restorableValues.has(p)) restorable++;
      if (swallowsPrecedingWords(d.text, p)) swallowedBeforeParty++;
      const inJoined = countOcc(joinedChunks, p);
      const inChunks = chunks.reduce((s, c) => s + countOcc(c, p), 0);
      if (inJoined > inChunks) splitAcrossChunks++;
    }
  }

  return {
    documents: docs.length,
    parties,
    leakedInDoc,
    fullyMasked,
    restorable,
    swallowedBeforeParty,
    splitAcrossChunks,
    rates: {
      leakedInDoc: pct(leakedInDoc, parties),
      fullyMasked: pct(fullyMasked, parties),
      restorable: pct(restorable, parties),
    },
  };
}

function measureOverRedaction() {
  const ids = allDocumentIds();
  let numRedacted = 0;
  let yearsRedacted = 0;
  let sectionsRedacted = 0;
  let isoRedacted = 0;

  for (const id of ids) {
    const text = loadSourceText(id);
    const safe = runSafetyNet(text);
    numRedacted += countOcc(safe, "[NUM_REDACTED]");
    for (const m of text.matchAll(YEAR_SPAN_RE)) {
      if (runSafetyNet(m[0]).includes("[NUM_REDACTED]")) yearsRedacted++;
    }
    for (const m of text.matchAll(SECTION_SPAN_RE)) {
      if (runSafetyNet(m[0]).includes("[NUM_REDACTED]")) sectionsRedacted++;
    }
    for (const m of text.matchAll(ISO_SPAN_RE)) {
      if (runSafetyNet(m[0]).includes("[NUM_REDACTED]")) isoRedacted++;
    }
  }

  return {
    documents: ids.length,
    numRedacted,
    yearsRedacted,
    sectionsRedacted,
    isoRedacted,
    yearShareOfNumRedacted: pct(yearsRedacted, numRedacted),
  };
}

/**
 * Measures the deterministic masking safety net (maskByRegex -> guardOutboundText) when Nano misses
 * an entity, plus chunk-boundary cuts (chunkText). No model, randomness, time or paths.
 */
function evaluate() {
  const tuningDocs = cuadSplit("tuning");
  const testDocs = cuadSplit("test");
  return {
    task: TASK,
    sources: sourceChecksums(),
    cuadParties: {
      tuning: measureParties(tuningDocs),
      test: measureParties(testDocs),
      all: measureParties([...tuningDocs, ...testDocs]),
    },
    overRedaction: measureOverRedaction(),
  };
}

describe("masking safety net on real contracts", () => {
  it(UPDATE ? "saves the result" : "matches the saved result", () => {
    const result = evaluate();
    console.log(JSON.stringify(result));
    if (UPDATE) saveResult(TASK, result);
    else expect(result).toEqual(loadSavedResult(TASK));
  });
});
