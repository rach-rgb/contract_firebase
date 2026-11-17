import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { datasetDir, datasetSha256 } from "./paths";

const NLI_ID = "contract-nli";
const CUAD_ID = "cuad";
const NLI_SPLITS = ["train", "dev", "test"];

let nliTexts: Map<string, string> | null = null;

function contractNliTexts(): Map<string, string> {
  if (nliTexts) return nliTexts;
  const dir = datasetDir(NLI_ID);
  nliTexts = new Map();
  for (const split of NLI_SPLITS) {
    const file: { documents: { id: number; text: string }[] } = JSON.parse(
      readFileSync(join(dir, `${split}.json`), "utf8"),
    );
    for (const d of file.documents) nliTexts.set(`${NLI_ID}:${d.id}`, d.text);
  }
  return nliTexts;
}

/** Full text of a document by id: `contract-nli:<n>` or `cuad:<file name>`. */
export function loadSourceText(id: string): string {
  if (id.startsWith(`${NLI_ID}:`)) {
    const text = contractNliTexts().get(id);
    if (text === undefined) throw new Error(`Unknown ContractNLI document: ${id}`);
    return text;
  }
  if (id.startsWith(`${CUAD_ID}:`)) {
    const name = id.slice(CUAD_ID.length + 1);
    return readFileSync(join(datasetDir(CUAD_ID), "full_contract_txt", name), "utf8");
  }
  throw new Error(`Unknown document id: ${id}`);
}

/** Every document id in both datasets, sorted: `contract-nli:<n>` and `cuad:<file name>`. */
export function allDocumentIds(): string[] {
  const nli = [...contractNliTexts().keys()].sort(
    (a, b) => Number(a.slice(NLI_ID.length + 1)) - Number(b.slice(NLI_ID.length + 1)),
  );
  const cuad = readdirSync(join(datasetDir(CUAD_ID), "full_contract_txt"))
    .filter((f) => f.endsWith(".txt"))
    .sort()
    .map((f) => `${CUAD_ID}:${f}`);
  return [...nli, ...cuad];
}

export interface LabeledNda {
  id: string;
  text: string;
  /** ContractNLI hypothesis id ("nda-16") -> "Entailment" | "Contradiction" | "NotMentioned". */
  labels: Record<string, string>;
}

/** ContractNLI documents of one split with their labels (first annotation set). */
export function contractNliSplit(split: "train" | "dev" | "test"): LabeledNda[] {
  const file: {
    documents: {
      id: number;
      text: string;
      annotation_sets: { annotations: Record<string, { choice: string }> }[];
    }[];
  } = JSON.parse(readFileSync(join(datasetDir(NLI_ID), `${split}.json`), "utf8"));
  return file.documents.map((d) => ({
    id: `${NLI_ID}:${d.id}`,
    text: d.text,
    labels: Object.fromEntries(
      Object.entries(d.annotation_sets[0].annotations).map(([k, v]) => [k, v.choice]),
    ),
  }));
}

/** Pinned archive checksums of the datasets the documents come from. */
export const sourceChecksums = () => ({
  [NLI_ID]: datasetSha256(NLI_ID),
  [CUAD_ID]: datasetSha256(CUAD_ID),
});

export interface CuadDocument {
  id: string;
  title: string;
  text: string;
  /** Unique trimmed answers to the CUAD "Parties" question, in document order. */
  parties: string[];
}

/**
 * CUAD documents with their "Parties" labels, partitioned deterministically by the SHA-256 of the
 * document title (the first 32-bit unsigned integer mod 5 === 0 -> "test", otherwise "tuning").
 */
export function cuadSplit(split: "tuning" | "test"): CuadDocument[] {
  const file: {
    data: {
      title: string;
      paragraphs: {
        context: string;
        qas: { id: string; answers: { text: string }[] }[];
      }[];
    }[];
  } = JSON.parse(readFileSync(join(datasetDir(CUAD_ID), "CUAD_v1.json"), "utf8"));
  return file.data
    .filter((d) => {
      const isTest = createHash("sha256").update(d.title).digest().readUInt32BE(0) % 5 === 0;
      return split === "test" ? isTest : !isTest;
    })
    .map((d) => {
      const para = d.paragraphs[0];
      const partiesQa = para.qas.find((q) => q.id.endsWith("__Parties"));
      const parties = [
        ...new Set((partiesQa?.answers ?? []).map((a) => a.text.trim()).filter(Boolean)),
      ];
      return { id: `${CUAD_ID}:${d.title}`, title: d.title, text: para.context, parties };
    });
}
