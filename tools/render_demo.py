"""Burn captions timed against an actual Playwright recording into a new demo."""

import json
import subprocess
from pathlib import Path


def timestamp(ms):
    ms = round(ms)
    return f"00:{ms // 60000:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


video = "geo-demo.webm"
duration = float(
    subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "csv=p=0",
            video,
        ]
    )
)
captions = json.loads(Path("captions.log").read_text(encoding="utf8"))
scale = 90000 / captions[-1][0]
lines = [
    f"{i + 1}\n{timestamp(a * scale)} --> {timestamp(b * scale - 30)}\n{text}\n"
    for i, ((a, text), (b, _)) in enumerate(zip(captions, captions[1:]))
]
Path("geo-demo.srt").write_text("\n".join(lines), encoding="utf8")
filters = f"setpts={90 / duration:.7f}*PTS,fps=25,pad=1440:1060:0:0:color=0x20263A,subtitles=geo-demo.srt:force_style='FontName=Arial,FontSize=8,Outline=0,Shadow=0,MarginV=9',tpad=stop_mode=clone:stop_duration=1"
subprocess.run(
    [
        "ffmpeg",
        "-n",
        "-loglevel",
        "error",
        "-i",
        video,
        "-vf",
        filters,
        "-t",
        "90",
        "-c:v",
        "libx264",
        "-crf",
        "19",
        "-preset",
        "veryfast",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "KiteRelay-Command.mp4",
    ],
    check=True,
)
