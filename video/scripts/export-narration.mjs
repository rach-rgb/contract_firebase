// Write out/narration.json (id, from, to, text) from src/timeline.ts for scripts/tts.py.
// Usage: npm run narration
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { NARRATION, FPS } = await import("../src/timeline.ts");

const out = join(ROOT, "out", "narration.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ fps: FPS, lines: NARRATION }, null, 2), "utf8");
console.log(`${NARRATION.length} lines -> ${out}`);
