"""Measure auto-annotator accuracy on a labelled set.

Two modes:

  # 1. Standard YOLO validation (needs a data.yaml with images/ + labels/)
  python validate.py --model /models/SDD-YOLOnv1.0.pt --data /data/drone.yaml

  # 2. Unlabelled sweep: detection rate and confidence distribution
  python validate.py --model /models/SDD-YOLOnv1.0.pt --images /data/images

Mode 2 exists because the production database currently holds only
auto-generated annotations (shape ids like "yolo-0"), which are not usable
as ground truth: comparing predictions against them understates accuracy.

For real metrics, hand-label a few hundred images and use mode 1. mAP@50
saturates quickly on a single-class detector; watch mAP@50-95, which is what
actually reflects box tightness.
"""

from __future__ import annotations

import argparse
import glob
import os
import statistics


def run_validation(model_path: str, data: str, imgsz: int, split: str) -> int:
    from ultralytics import YOLO

    model = YOLO(model_path)
    metrics = model.val(data=data, imgsz=imgsz, split=split, verbose=False)
    box = metrics.box
    print("images      {}".format(getattr(metrics, "seen", "n/a")))
    print("precision   {:.4f}".format(box.mp))
    print("recall      {:.4f}".format(box.mr))
    print("mAP@50      {:.4f}".format(box.map50))
    print("mAP@50-95   {:.4f}".format(box.map))
    names = getattr(metrics, "names", {}) or {}
    for index, ap in enumerate(getattr(box, "maps", []) or []):
        print("  class {}: mAP@50-95 {:.4f}".format(names.get(index, index), ap))
    return 0


def run_sweep(model_path: str, images_dir: str, imgsz: int, conf: float) -> int:
    from PIL import Image
    from ultralytics import YOLO

    model = YOLO(model_path)
    files = sorted(glob.glob(os.path.join(images_dir, "**", "*.jpg"), recursive=True))
    files += sorted(glob.glob(os.path.join(images_dir, "**", "*.png"), recursive=True))
    if not files:
        print("no images under {}".format(images_dir))
        return 1

    scores = []
    counts = []
    for path in files:
        img = Image.open(path).convert("RGB")
        result = model.predict(img, conf=conf, imgsz=imgsz, verbose=False)[0]
        boxes = result.boxes
        best = float(boxes.conf.max()) if boxes is not None and len(boxes) else 0.0
        scores.append(best)
        counts.append(len(boxes) if boxes is not None else 0)

    print("images      {}".format(len(files)))
    for threshold in (0.5, 0.25, 0.1):
        hit = sum(1 for score in scores if score >= threshold)
        print("  >= {:<4} {}/{} ({:.0f}%)".format(threshold, hit, len(files), 100.0 * hit / len(files)))
    print("top-conf    min={:.3f} median={:.3f} max={:.3f}".format(
        min(scores), statistics.median(scores), max(scores)))
    print("boxes/image mean={:.2f} max={}".format(statistics.mean(counts), max(counts)))
    print("lowest confidence:")
    for score, path in sorted(zip(scores, files))[:5]:
        print("  {:.3f}  {}".format(score, os.path.basename(path)))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="auto-annotator accuracy check")
    parser.add_argument("--model", required=True)
    parser.add_argument("--data", help="data.yaml for true validation")
    parser.add_argument("--images", help="directory for an unlabelled sweep")
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--split", default="val")
    parser.add_argument("--conf", type=float, default=0.01)
    args = parser.parse_args()

    if args.data:
        return run_validation(args.model, args.data, args.imgsz, args.split)
    if args.images:
        return run_sweep(args.model, args.images, args.imgsz, args.conf)
    parser.error("pass either --data or --images")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
