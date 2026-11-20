// Cut, crop and retime the screen recordings listed in clips.json into public/clips/<id>.mp4.
// Usage: npm run clips            (all clips)
//        npm run clips -- a6-review  (only the named clips)
// Needs ffmpeg on PATH, or FFMPEG=<path to ffmpeg.exe>.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "public", "clips");
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";

const config = JSON.parse(readFileSync(join(ROOT, "clips.json"), "utf8"));
const only = process.argv.slice(2);
// Relative paths are resolved against video/ (default: video/recordings, git-ignored).
const sourceDir = resolve(ROOT, process.env.VIDEO_SRC_DIR ?? config.sourceDir);
const { width, height, fps } = config.output;

mkdirSync(OUT_DIR, { recursive: true });

for (const clip of config.clips) {
  if (only.length && !only.includes(clip.id)) continue;
  const crop = { ...config.defaultCrop, ...clip.crop };
  const speed = clip.speed ?? 1;
  const filters = [
    `crop=${crop.w}:${crop.h}:${crop.x}:${crop.y}`,
    `scale=${width}:${height}:flags=lanczos`,
    `setpts=(PTS-STARTPTS)/${speed}`,
    `fps=${fps}`,
  ].join(",");
  const out = join(OUT_DIR, `${clip.id}.mp4`);
  const args = [
    "-v",
    "error",
    "-y",
    "-ss",
    String(clip.start),
    "-to",
    String(clip.end),
    "-i",
    join(sourceDir, clip.source),
    "-vf",
    filters,
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "16",
    "-pix_fmt",
    "yuv420p",
    out,
  ];
  const frames = Math.round(((clip.end - clip.start) / speed) * fps);
  process.stdout.write(
    `${clip.id}: ${clip.source} ${clip.start}-${clip.end}s x${speed} -> ${frames}f ... `,
  );
  const r = spawnSync(FFMPEG, args, { stdio: ["ignore", "ignore", "inherit"] });
  if (r.status !== 0) {
    console.log("failed");
    process.exit(r.status ?? 1);
  }
  console.log("ok");
}
