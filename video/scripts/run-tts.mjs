// Run scripts/tts.py with the project's Python venv on Windows, macOS or Linux.
// Usage: npm run tts [-- <line ids>]
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const candidates = [
  join(ROOT, ".venv-tts", "Scripts", "python.exe"),
  join(ROOT, ".venv-tts", "bin", "python"),
];
const python = candidates.find((p) => existsSync(p));
if (!python) {
  console.error("No .venv-tts found. See README section 내레이션 to set it up.");
  process.exit(1);
}
const r = spawnSync(python, [join(ROOT, "scripts", "tts.py"), ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, PYTHONIOENCODING: "utf-8" },
});
process.exit(r.status ?? 1);
