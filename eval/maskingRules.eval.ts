import { describe, expect, it } from "vitest";
import golden from "../shared/golden/ndas.json";
import rules from "../shared/masking-rules.json";
import { Masker, maskByRegex, regexMask } from "@/features/masking/regexMask";
import { allDocumentIds, loadSourceText, sourceChecksums } from "./datasets/documents";
import { loadSavedResult, saveResult } from "./results";

const TASK = "masking-rules";
const UPDATE = import.meta.env.MODE === "eval-update";
/** Rules that find people, places, dates and code names by context (added 2026-11-19). */
const CONTEXT_RULES = new Set([
  "gov-body",
  "date",
  "us-street-address",
  "us-city-state-zip",
  "kr-road-address",
  "project-codename",
  "person-after-label",
  "person-signature",
  "person-honorific",
]);
const TOP_SHOWN = 15;

const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 1e4) / 1e4);

/** Share of the golden entities of each type that the built-in rules hide with that type. */
function goldenRecall() {
  const byType: Record<string, { entities: number; hidden: number; rate: number }> = {};
  for (const doc of golden.documents.filter((d) => d.lang === "en")) {
    const { map, items } = maskByRegex(doc.text);
    const typeOf = new Map([...map].map(([ph, original]) => [original, items.get(ph)?.type]));
    for (const e of doc.entities) {
      const row = (byType[e.type] ??= { entities: 0, hidden: 0, rate: 0 });
      row.entities++;
      if (typeOf.get(e.text) === e.type) row.hidden++;
    }
  }
  for (const row of Object.values(byType)) row.rate = pct(row.hidden, row.entities);
  return byType;
}

/**
 * How often each context rule fires on real contracts. There are no labels for people or
 * addresses, so this is a regression guard; the most frequent matches are printed for review.
 */
function realContractHits() {
  const texts = allDocumentIds().map(loadSourceText);
  const result: Record<string, { hits: number; documents: number }> = {};
  for (const rule of rules.regexRules.filter((r) => CONTEXT_RULES.has(r.name))) {
    const re = new RegExp(rule.pattern, rule.flags);
    const counts = new Map<string, number>();
    let hits = 0;
    let documents = 0;
    for (const text of texts) {
      const found = [...text.matchAll(re)].map((m) => m.groups?.value ?? m[0]);
      if (found.length) documents++;
      hits += found.length;
      for (const f of found) counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    result[rule.name] = { hits, documents };
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, TOP_SHOWN);
    console.log(`${rule.name}: ${top.map(([k, v]) => `${k} (${v})`).join(" | ")}`);
  }
  return { documents: texts.length, rules: result };
}

/** Short names hidden on top of the rules: defined aliases and names without "Inc.". */
function aliasHits() {
  const ids = allDocumentIds();
  const counts = new Map<string, number>();
  let aliases = 0;
  let documents = 0;
  for (const id of ids) {
    const text = loadSourceText(id);
    const rulesOnly = new Masker();
    regexMask(text, rulesOnly);
    const known = new Set(rulesOnly.map.values());
    const added = [...maskByRegex(text).map.values()].filter((v) => !known.has(v));
    aliases += added.length;
    if (added.length > 0) documents++;
    for (const a of added) counts.set(a, (counts.get(a) ?? 0) + 1);
  }
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, TOP_SHOWN * 2);
  console.log(`aliases: ${top.map(([k, v]) => `${k} (${v})`).join(" | ")}`);
  return { documents: ids.length, aliasesHidden: aliases, documentsWithAliases: documents };
}

function evaluate() {
  return {
    task: TASK,
    sources: sourceChecksums(),
    goldenEnglishRecall: goldenRecall(),
    realContracts: realContractHits(),
    aliases: aliasHits(),
  };
}

describe("context masking rules", () => {
  it(UPDATE ? "saves the result" : "matches the saved result", () => {
    const result = evaluate();
    console.log(JSON.stringify(result));
    if (UPDATE) saveResult(TASK, result);
    else expect(result).toEqual(loadSavedResult(TASK));
  });
});
