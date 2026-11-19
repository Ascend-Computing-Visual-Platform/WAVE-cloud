"""Generate versioned web media; requires FFmpeg (libx264) and Pillow.

Run once when preparing media, not during deployment. Originals stay untouched.
Existing outputs are refused: bump the version for a new published encoding.
"""

import argparse
import io
from pathlib import Path
import subprocess

from PIL import Image


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg", default="ffmpeg", help="FFmpeg executable path")
    args = parser.parse_args()
    public = Path(__file__).resolve().parents[1] / "frontend" / "public"
    media = public / "media"
    outputs = [
        media / name for name in (
            "wave-defense-demo-web-v1.mp4", "wave-defense-poster-v1.webp",
            "wave-logo-light-v1.webp", "wave-logo-dark-v1.webp",
            "wave-favicon-v1.png", "wave-touch-icon-v1.png",
        )
    ]
    existing = [str(path) for path in outputs if path.exists()]
    if existing:
        parser.error("Refusing to overwrite: " + ", ".join(existing))
    source = media / "wave-defense-demo.mp4"
    subprocess.run([
        args.ffmpeg, "-hide_banner", "-nostdin", "-n", "-i", str(source),
        "-map", "0:v:0", "-map", "0:a:0", "-map_metadata", "-1",
        "-c:v", "libx264", "-preset", "slow", "-crf", "24",
        "-maxrate", "1150k", "-bufsize", "1150k", "-pix_fmt", "yuv420p",
        "-g", "60", "-threads", "4", "-c:a", "aac", "-b:a", "64k",
        "-movflags", "+faststart", str(outputs[0]),
    ], check=True)
    poster = subprocess.run([
        args.ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin",
        "-ss", "3", "-i", str(source), "-frames:v", "1",
        "-vf", "scale=960:-1", "-f", "image2pipe", "-vcodec", "png", "pipe:1",
    ], check=True, capture_output=True).stdout
    with Image.open(io.BytesIO(poster)) as image:
        image.save(outputs[1], "WEBP", quality=78, method=6)
    for filename, destination in [("wave.png", outputs[2]), ("wave_dark.png", outputs[3])]:
        with Image.open(public / filename) as image:
            image = image.convert("RGBA")
            image = image.resize((round(image.width * 96 / image.height), 96), Image.Resampling.LANCZOS)
            image.save(destination, "WEBP", quality=90, method=6)
    with Image.open(public / "wave-app-icon.png") as icon:
        for size, destination in [(32, outputs[4]), (180, outputs[5])]:
            icon.resize((size, size), Image.Resampling.LANCZOS).save(destination, "PNG", optimize=True)
    for output in outputs:
        print(f"{output.name}: {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
