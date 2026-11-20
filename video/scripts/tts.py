"""Synthesize the English narration with Kokoro (offline) into public/audio/voice/.

Reads out/narration.json (from `npm run narration`), writes one WAV per line plus
public/audio/voice/manifest.json with each clip's length in frames. A line that runs longer than its
caption window is re-synthesized slightly faster (up to MAX_SPEED); lines that still do not fit are
reported so the timeline can be adjusted.

Usage (from video/):
  .venv-tts/Scripts/python scripts/tts.py                 # all lines
  .venv-tts/Scripts/python scripts/tts.py s6-2 s9-1       # only these ids
Environment: TTS_VOICE (default af_heart), TTS_SPEED (default 1.0).
"""

import json
import os
import sys
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "tts-models" / "kokoro-v1.0.onnx"
VOICES = ROOT / "tts-models" / "voices-v1.0.bin"
SRC = ROOT / "out" / "narration.json"
OUT = ROOT / "public" / "audio" / "voice"

VOICE = os.environ.get("TTS_VOICE", "af_heart")
BASE_SPEED = float(os.environ.get("TTS_SPEED", "1.0"))
MAX_SPEED = 1.2
# The voice starts LEAD frames after the caption appears and should end TAIL frames before it goes.
LEAD = 4
TAIL = 6


def main() -> int:
    data = json.loads(SRC.read_text(encoding="utf-8"))
    fps = data["fps"]
    only = set(sys.argv[1:])
    OUT.mkdir(parents=True, exist_ok=True)
    manifest_path = OUT / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    manifest = {k: v for k, v in manifest.items() if k in {l["id"] for l in data["lines"]}}

    kokoro = Kokoro(str(MODEL), str(VOICES))
    overflow = []
    for line in data["lines"]:
        if only and line["id"] not in only:
            continue
        window = (line["to"] - line["from"] - LEAD - TAIL) / fps
        speed = BASE_SPEED
        while True:
            samples, rate = kokoro.create(line["text"], voice=VOICE, speed=speed, lang="en-us")
            seconds = len(samples) / rate
            if seconds <= window or speed >= MAX_SPEED:
                break
            speed = min(MAX_SPEED, round(speed * seconds / window * 1.02 + 0.01, 3))
        sf.write(OUT / f"{line['id']}.wav", samples, rate)
        frames = int(seconds * fps + 0.999)
        manifest[line["id"]] = {"text": line["text"], "frames": frames, "speed": speed, "voice": VOICE}
        status = "ok" if seconds <= window else f"OVER by {seconds - window:.2f}s"
        print(f"{line['id']:7} {seconds:5.2f}s / {window:5.2f}s  x{speed:<5} {status}")
        if seconds > window:
            overflow.append(line["id"])

    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    if overflow:
        print("Lines longer than their caption window:", ", ".join(overflow))
    return 0


if __name__ == "__main__":
    sys.exit(main())
