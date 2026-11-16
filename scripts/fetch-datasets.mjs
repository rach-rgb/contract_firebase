// Downloads the public contract datasets listed in eval/datasets.json into data/<id>/
// (git-ignored; real contracts are never committed). Every download is checked against
// the pinned SHA-256, so all developers get byte-identical data.
//
// Usage: node scripts/fetch-datasets.mjs [--only <id>] [--accept-terms] [--force]
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { unzipSync } from "fflate";

const ROOT = process.cwd();
const DATA_DIR = join(ROOT, "data");
const CONFIG_PATH = join(ROOT, "eval", "datasets.json");
const MARKER = ".dataset-sha256";

const { values } = parseArgs({
  options: {
    only: { type: "string" },
    "accept-terms": { type: "boolean", default: false },
    force: { type: "boolean", default: false },
  },
});

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Zip entry names are untrusted: reject absolute paths, drive letters, backslashes and "..". */
function safeRelativePath(name) {
  if (name.startsWith("/") || name.includes("\\") || name.includes(":")) return null;
  if (name.split("/").includes("..")) return null;
  return name;
}

async function download(url) {
  // Zenodo rejects requests without a User-Agent (403). A generic client name is enough.
  const res = await fetch(url, { redirect: "follow", headers: { "User-Agent": "dataset-fetch" } });
  if (!res.ok) throw new Error(`Download failed (${res.status}) for ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

function extract(zipBytes, dataset, targetDir) {
  const skipped = [];
  const files = unzipSync(zipBytes, {
    filter: ({ name }) => {
      if (name.endsWith("/")) return false;
      if (dataset.exclude.some((prefix) => name.startsWith(prefix))) return false;
      if (!safeRelativePath(name)) {
        skipped.push(name);
        return false;
      }
      return true;
    },
  });
  const root = resolve(targetDir);
  let count = 0;
  for (const [name, bytes] of Object.entries(files)) {
    const relative = name.startsWith(dataset.stripPrefix)
      ? name.slice(dataset.stripPrefix.length)
      : name;
    const out = resolve(root, relative);
    if (!out.startsWith(root + sep)) throw new Error(`Entry escapes target directory: ${name}`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, bytes);
    count++;
  }
  return { count, skipped };
}

async function fetchDataset(id, dataset) {
  const targetDir = join(DATA_DIR, id);
  const marker = join(targetDir, MARKER);
  if (
    !values.force &&
    existsSync(marker) &&
    readFileSync(marker, "utf8").trim() === dataset.sha256
  ) {
    console.log(`[${id}] up to date`);
    return;
  }
  if (dataset.termsUrl && !values["accept-terms"]) {
    throw new Error(
      `[${id}] Downloading means accepting its terms: ${dataset.termsUrl}\n` +
        `Read them, then re-run with --accept-terms.`,
    );
  }
  console.log(`[${id}] downloading ${dataset.url} (${dataset.license})`);
  const zipBytes = await download(dataset.url);
  const actual = sha256(zipBytes);
  if (actual !== dataset.sha256) {
    throw new Error(`[${id}] SHA-256 mismatch: expected ${dataset.sha256}, got ${actual}`);
  }
  rmSync(targetDir, { recursive: true, force: true });
  mkdirSync(targetDir, { recursive: true });
  const { count, skipped } = extract(zipBytes, dataset, targetDir);
  writeFileSync(marker, `${dataset.sha256}\n`, "utf8");
  console.log(`[${id}] extracted ${count} files to data/${id}/`);
  if (skipped.length) console.log(`[${id}] skipped ${skipped.length} unsafe zip entries`);
  console.log(`[${id}] cite: ${dataset.citation}`);
}

const config = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
const ids = values.only ? [values.only] : Object.keys(config);
for (const id of ids) {
  if (!config[id]) throw new Error(`Unknown dataset "${id}". Known: ${Object.keys(config)}`);
  await fetchDataset(id, config[id]);
}
