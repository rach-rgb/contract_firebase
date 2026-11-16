import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const RESULTS_DIR = join(process.cwd(), "eval", "results");

export const sha256Of = (value: unknown): string =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

export const resultPath = (task: string) => join(RESULTS_DIR, `${task}.json`);

export function saveResult(task: string, result: unknown): void {
  const path = resultPath(task);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(result, null, 2)}\n`, "utf8");
}

export function loadSavedResult(task: string): unknown {
  const path = resultPath(task);
  if (!existsSync(path)) {
    throw new Error(`No saved result at eval/results/${task}.json. Run: npm run eval:update`);
  }
  return JSON.parse(readFileSync(path, "utf8"));
}
