// Write out/demo.en.srt from the captions in src/timeline.ts (the same text burned into the video).
// Usage: npm run srt
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { SRT_CUES: CAPTIONS, FPS } = await import("../src/timeline.ts");

const stamp = (frame) => {
  const ms = Math.round((frame / FPS) * 1000);
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

const body = CAPTIONS.map(
  (c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.text}\n`,
).join("\n");
const out = join(ROOT, "out", "demo.en.srt");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, body, "utf8");
console.log(`${CAPTIONS.length} captions -> ${out}`);
