"""WAVE tracking runner: detector inference + ByteTrack association on video sequences.

Usage:
    python tools/wave_track.py --model best.pt --source <video|dir|glob> \
        --tracker bytetrack.yaml --conf 0.25 --output <dir>

Outputs MOT-format results (frame, id, x, y, w, h, conf, -1, -1, -1) per sequence.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import time

import yaml


def _require_yolo():
    """Import YOLO lazily. ultralytics is AGPL-3.0 and is deliberately kept out of
    the default install (see requirements-yolo.txt), so this raises an actionable
    error instead of a bare ImportError. Kept local so the script stays
    self-contained when copied into a training environment on its own."""
    try:
        from ultralytics import YOLO
    except ImportError as exc:
        raise RuntimeError(
            "ultralytics is not installed. It is AGPL-3.0 licensed and therefore not "
            "part of the default install; install it with "
            "`pip install -r requirements-yolo.txt` if you can comply with AGPL-3.0."
        ) from exc
    return YOLO


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="WAVE local tracking runner")
    parser.add_argument("--model", required=True, help="trained detector .pt path")
    parser.add_argument("--source", required=True, help="video file or image-sequence directory")
    parser.add_argument("--tracker", default="bytetrack.yaml", help="tracker config name")
    parser.add_argument("--conf", type=float, default=0.25, help="detection confidence threshold")
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--device", default="0")
    parser.add_argument("--output", default="track_output")
    parser.add_argument("--classes", type=int, nargs="*", default=None, help="track only these class ids")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    start = time.time()

    YOLO = _require_yolo()

    model = YOLO(args.model)
    output_dir = Path(args.output)
    output_dir.mkdir(parents=True, exist_ok=True)

    results = model.track(
        source=args.source,
        tracker=args.tracker,
        conf=args.conf,
        imgsz=args.imgsz,
        device=args.device,
        persist=True,          # persistent track IDs across frames
        classes=args.classes,
        stream=False,
    )

    # Accumulate MOT-format results keyed by source
    source_is_dir = Path(args.source).is_dir()
    per_source: dict[str, list[list[float]]] = {}
    for frame_idx, frame_results in enumerate(results, start=1):
        boxes = frame_results.boxes
        if boxes is None:
            continue
        if source_is_dir:
            # One sequence for the whole directory (video-frame convention)
            seq = "sequence"
        else:
            seq = Path(getattr(frame_results, "path", "video")).stem
        for box in boxes:
            track_id = box.id
            if track_id is None:
                continue
            xywh = box.xywh[0].tolist()  # x_center, y_center, w, h
            conf = float(box.conf[0])
            cls = int(box.cls[0])
            # MOT format: frame, id, x, y, w, h, conf, -1, -1, -1
            per_source.setdefault(seq, []).append(
                [float(frame_idx), float(track_id[0]), xywh[0], xywh[1], xywh[2], xywh[3], conf, -1.0, -1.0, -1.0]
            )

    summary = {
        "status": "succeeded",
        "tracker": args.tracker,
        "conf": args.conf,
        "duration_sec": round(time.time() - start, 3),
        "sequences": {},
    }
    for seq, rows in per_source.items():
        out_file = output_dir / f"{seq}.txt"
        with out_file.open("w") as f:
            for row in sorted(rows):
                f.write(",".join(f"{v:.6f}" for v in row) + "\n")
        track_ids = {row[1] for row in rows}
        summary["sequences"][seq] = {
            "frames": len({row[0] for row in rows}),
            "detections": len(rows),
            "unique_track_ids": len(track_ids),
            "output": str(out_file),
        }
        print(f"[track] {seq}: frames={summary['sequences'][seq]['frames']}, "
              f"ids={summary['sequences'][seq]['unique_track_ids']}")

    (output_dir / "track_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps({"summary": summary}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
