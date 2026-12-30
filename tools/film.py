"""The voice and the final cut of the demo video. The picture comes from tools/record.mjs.

    python tools/film.py voice <work-dir>             speak tools/narration.json and time every word
    node tools/record.mjs <work-dir>                  film the running app to those times
    python tools/film.py join <work-dir> <out.mp4>    put the two together

"voice" sends the narration text to Microsoft's online speech service (edge-tts).
"""
from __future__ import annotations

import asyncio
import json
import re
import subprocess
import sys
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import imageio_ffmpeg

FF = imageio_ffmpeg.get_ffmpeg_exe()
VOICE, RATE, FPS, GAP = "en-IN-NeerjaNeural", "+2%", 25, 0.5
SCENES = json.loads(Path("tools/narration.json").read_text(encoding="utf-8"))


def seconds(file: Path) -> float:
    said = subprocess.run([FF, "-i", str(file)], capture_output=True, text=True).stderr
    h, m, s = re.search(r"Duration: (\d+):(\d+):([\d.]+)", said).groups()
    return int(h) * 3600 + int(m) * 60 + float(s)


async def speak(scene: dict, out: Path, gate: asyncio.Semaphore) -> list[dict]:
    import edge_tts
    async with gate:
        for attempt in range(5):
            words, sound = [], bytearray()
            try:
                async for part in edge_tts.Communicate(scene["say"], VOICE, rate=RATE, boundary="WordBoundary").stream():
                    if part["type"] == "audio":
                        sound += part["data"]
                    elif part["type"] == "WordBoundary":
                        words.append(dict(word=part["text"], at=round(part["offset"] / 1e7, 3)))
                if len(sound) > 20000 and words:
                    out.write_bytes(sound)
                    return words
            except Exception as problem:  # the service drops a connection now and then
                print("  retrying", scene["id"], type(problem).__name__)
            await asyncio.sleep(1.5 * (attempt + 1))
    raise SystemExit(f"no sound for {scene['id']}")


async def voice(work: Path) -> None:
    (work / "audio").mkdir(parents=True, exist_ok=True)
    gate = asyncio.Semaphore(4)
    files = [work / "audio" / f"{s['id']}.mp3" for s in SCENES]
    words = await asyncio.gather(*(speak(s, f, gate) for s, f in zip(SCENES, files)))
    timing, frame = [], 0
    for scene, file, said in zip(SCENES, files, words):
        dur = seconds(file)
        n = round((dur + GAP) * FPS)  # whole frames, so sound and picture cannot drift apart
        timing.append(dict(id=scene["id"], title=scene["title"], file=file.name, dur=round(dur, 3), start=frame, frames=n, words=said))
        frame += n
    (work / "timing.json").write_text(json.dumps(timing, indent=1), encoding="utf-8")
    for t in timing:
        print(f"{t['id']:14s} {t['dur']:6.2f} s  starts {t['start'] / FPS:6.1f} s  {len(t['words'])} words")
    print(f"total {int(frame / FPS // 60)} min {frame / FPS % 60:.1f} s")


def cut(work: Path, t: dict) -> Path:
    """One scene as a silent clip, each picture held for as long as it was on screen."""
    filmed = work / "frames" / f"{t['id']}.json"
    shots = json.loads(filmed.read_text())
    if (held := sum(s["hold"] for s in shots)) != t["frames"]:
        raise SystemExit(f"{t['id']} was filmed for {held} frames but its narration needs {t['frames']}: film it again")
    out = work / "cut" / f"{t['id']}.mp4"
    if out.exists() and out.stat().st_mtime > filmed.stat().st_mtime:
        return out
    folder = (work / "frames" / t["id"]).resolve().as_posix()
    held_for = [f"file '{folder}/{s['name']}'\nduration {s['hold'] / FPS:.2f}\n" for s in shots]
    listing = work / "cut" / f"{t['id']}.txt"
    listing.write_text("".join(held_for) + f"file '{folder}/{shots[-1]['name']}'\n", encoding="utf-8")
    part = out.with_suffix(".part.mp4")
    subprocess.run(
        [FF, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing),
         # A JPEG and an HD video store colour differently; converting here keeps the app's own colours.
         "-vf", f"scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p,fps={FPS}",
         "-frames:v", str(t["frames"]), "-c:v", "libx264", "-preset", "fast", "-crf", "19", "-profile:v", "high", "-level", "4.1", "-g", "50", "-threads", "4",
         "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-an", str(part)],
        check=True)
    part.replace(out)
    return out


def join(work: Path, out: Path) -> None:
    timing = json.loads((work / "timing.json").read_text(encoding="utf-8"))
    (work / "cut").mkdir(exist_ok=True)
    with ThreadPoolExecutor(3) as pool:
        clips = list(pool.map(lambda t: cut(work, t), timing))
    with wave.open(str(work / "voice.wav"), "wb") as track:
        track.setnchannels(1), track.setsampwidth(2), track.setframerate(48000)
        for t in timing:
            pcm = subprocess.run([FF, "-loglevel", "error", "-i", str(work / "audio" / t["file"]), "-f", "s16le", "-ac", "1", "-ar", "48000", "-"],
                                 capture_output=True, check=True).stdout
            size = t["frames"] * 48000 // FPS * 2
            track.writeframes(pcm[:size].ljust(size, b"\0"))
    (work / "clips.txt").write_text("".join(f"file '{c.resolve().as_posix()}'\n" for c in clips), encoding="utf-8")
    subprocess.run(
        [FF, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(work / "clips.txt"), "-i", str(work / "voice.wav"),
         "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", "volume=5dB,alimiter=limit=0.84:level=disabled",
         "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-metadata", "title=Dhaga, demo by Team Outliers", "-movflags", "+faststart", str(out)],
        check=True)
    print(out, f"{int(seconds(out) // 60)} min {seconds(out) % 60:.1f} s, {out.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    if sys.argv[1] == "voice":
        asyncio.run(voice(Path(sys.argv[2])))
    else:
        join(Path(sys.argv[2]), Path(sys.argv[3]))
