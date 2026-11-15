import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DATA_DIR = join(process.cwd(), "data");
const MARKER = ".dataset-sha256";

/** Directory of a fetched dataset; fails with the fix when it has not been downloaded. */
export function datasetDir(id: string): string {
  const dir = join(DATA_DIR, id);
  if (!existsSync(join(dir, MARKER))) {
    throw new Error(`Dataset "${id}" is missing. Run: npm run data:fetch -- --accept-terms`);
  }
  return dir;
}

export const datasetSha256 = (id: string): string =>
  readFileSync(join(datasetDir(id), MARKER), "utf8").trim();
