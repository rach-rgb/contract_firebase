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

/** Pinned archive checksums of the datasets the documents come from. */
export const sourceChecksums = () => ({
  [NLI_ID]: datasetSha256(NLI_ID),
  [CUAD_ID]: datasetSha256(CUAD_ID),
});
