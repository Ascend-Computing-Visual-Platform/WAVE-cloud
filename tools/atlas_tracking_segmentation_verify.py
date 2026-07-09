#!/usr/bin/env python3
"""Run tracking/segmentation Ascend feasibility probes and save visuals."""

from __future__ import annotations

import json
import math
import os
import sys
import time
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from ais_bench.infer.interface import InferSession


WORK_DIR = Path(os.environ.get("WAVE_ATLAS_WORKDIR", "/home/HwHiAiUser/wave_tracking_seg_poc"))
SAMPLE_UNETPP = Path("/home/HwHiAiUser/samples/notebooks/07-Unet++")
SAMPLE_YOLO = Path("/home/HwHiAiUser/samples/notebooks/01-yolov5")


def ensure_dir(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True)


def normalize_image(img: np.ndarray, size: tuple[int, int] = (96, 96), channels: int = 3) -> np.ndarray:
    resized = cv2.resize(img, size)
    if channels == 1:
        resized = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
        arr = resized.astype(np.float32)[None, ...] / 255.0
        return arr
    arr = resized.astype(np.float32) / 255.0
    return arr.transpose(2, 0, 1)


def colorize_mask(mask: np.ndarray, base: np.ndarray, color=(255, 40, 40)) -> np.ndarray:
    m = mask.astype(np.float32)
    if m.max() > m.min():
        m = (m - m.min()) / (m.max() - m.min())
    m = cv2.resize(m, (base.shape[1], base.shape[0]))
    overlay = base.copy().astype(np.float32)
    color_arr = np.array(color, dtype=np.float32)
    alpha = np.clip(m[..., None] * 0.7, 0, 0.7)
    overlay = overlay * (1 - alpha) + color_arr * alpha
    return np.clip(overlay, 0, 255).astype(np.uint8)


def save_captioned(path: Path, img: np.ndarray, caption: str) -> None:
    rgb = img[:, :, ::-1] if img.ndim == 3 else cv2.cvtColor(img, cv2.COLOR_GRAY2RGB)
    canvas = Image.fromarray(rgb)
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([0, 0, canvas.width, 24], fill=(0, 0, 0))
    draw.text((8, 5), caption, fill=(255, 255, 255))
    canvas.save(path)


def synthetic_seg_image() -> np.ndarray:
    img = np.full((192, 192, 3), 245, dtype=np.uint8)
    cv2.circle(img, (75, 82), 38, (70, 130, 230), -1)
    cv2.rectangle(img, (108, 98), (164, 154), (80, 190, 115), -1)
    cv2.line(img, (20, 170), (172, 18), (45, 45, 45), 3)
    return img


def infer_segmentation(model_path: Path, model_name: str, out_path: Path, input_name: str = "synthetic", channels: int = 3) -> dict:
    model = InferSession(0, str(model_path))
    src = synthetic_seg_image()
    inp = normalize_image(src, channels=channels)[None, ...]
    t0 = time.perf_counter()
    out = model.infer([inp])[0]
    latency = (time.perf_counter() - t0) * 1000.0
    mask = np.asarray(out).reshape(-1, out.shape[-2], out.shape[-1])[0]
    vis = colorize_mask(mask, src)
    save_captioned(out_path, vis, f"{model_name} OM inference, {latency:.2f} ms")
    return {
        "model": model_name,
        "mode": "om_inference",
        "input": input_name,
        "output_shape": list(np.asarray(out).shape),
        "latency_ms": round(latency, 3),
        "visual": str(out_path),
    }


def infer_siamfcpp(model_path: Path, out_path: Path) -> dict:
    model = InferSession(0, str(model_path))
    template = np.full((192, 192, 3), 236, dtype=np.uint8)
    search = template.copy()
    cv2.rectangle(template, (67, 70), (119, 122), (42, 126, 230), -1)
    cv2.rectangle(search, (96, 84), (148, 136), (42, 126, 230), -1)
    cv2.circle(search, (56, 138), 19, (40, 180, 100), -1)

    tin = normalize_image(template, channels=1)[None, ...]
    sin = normalize_image(search, channels=1)[None, ...]
    t0 = time.perf_counter()
    out = model.infer([tin, sin])[0]
    latency = (time.perf_counter() - t0) * 1000.0
    score = np.asarray(out).reshape(out.shape[-2], out.shape[-1])
    peak_y, peak_x = np.unravel_index(int(np.argmax(score)), score.shape)
    cx = int(peak_x / score.shape[1] * search.shape[1])
    cy = int(peak_y / score.shape[0] * search.shape[0])
    vis = search.copy()
    cv2.rectangle(vis, (max(0, cx - 26), max(0, cy - 26)), (min(191, cx + 26), min(191, cy + 26)), (0, 0, 255), 2)
    cv2.drawMarker(vis, (cx, cy), (255, 0, 0), markerType=cv2.MARKER_CROSS, markerSize=18, thickness=2)
    heat = cv2.resize(score, (192, 192))
    if heat.max() > heat.min():
        heat = (heat - heat.min()) / (heat.max() - heat.min())
    heatmap = cv2.applyColorMap((heat * 255).astype(np.uint8), cv2.COLORMAP_JET)
    combo = np.concatenate([template, vis, cv2.addWeighted(search, 0.45, heatmap, 0.55, 0)], axis=1)
    save_captioned(out_path, combo, f"SiamFC++ minimal OM score map, {latency:.2f} ms")
    return {
        "model": "SiamFC++",
        "mode": "minimal_om_score_probe",
        "output_shape": list(np.asarray(out).shape),
        "latency_ms": round(latency, 3),
        "peak_xy": [cx, cy],
        "visual": str(out_path),
    }


def iou(a, b) -> float:
    ax1, ay1, ax2, ay2 = a
    bx1, by1, bx2, by2 = b
    ix1, iy1 = max(ax1, bx1), max(ay1, by1)
    ix2, iy2 = min(ax2, bx2), min(ay2, by2)
    iw, ih = max(0, ix2 - ix1), max(0, iy2 - iy1)
    inter = iw * ih
    area_a = max(0, ax2 - ax1) * max(0, ay2 - ay1)
    area_b = max(0, bx2 - bx1) * max(0, by2 - by1)
    denom = area_a + area_b - inter
    return 0.0 if denom <= 0 else inter / denom


def update_tracks(tracks: list[dict], detections: list[dict], next_id: int) -> tuple[list[dict], int]:
    unmatched = set(range(len(detections)))
    for tr in tracks:
        best_idx, best_iou = None, 0.0
        for idx in list(unmatched):
            val = iou(tr["bbox"], detections[idx]["bbox"])
            if val > best_iou:
                best_idx, best_iou = idx, val
        if best_idx is not None and best_iou >= 0.25:
            det = detections[best_idx]
            tr["bbox"] = det["bbox"]
            tr["score"] = det["score"]
            tr["age"] = 0
            tr["history"].append(((det["bbox"][0] + det["bbox"][2]) // 2, (det["bbox"][1] + det["bbox"][3]) // 2))
            unmatched.remove(best_idx)
        else:
            tr["age"] += 1
    tracks = [tr for tr in tracks if tr["age"] <= 2]
    for idx in sorted(unmatched):
        det = detections[idx]
        cx = (det["bbox"][0] + det["bbox"][2]) // 2
        cy = (det["bbox"][1] + det["bbox"][3]) // 2
        tracks.append({"id": next_id, "bbox": det["bbox"], "score": det["score"], "age": 0, "history": [(cx, cy)]})
        next_id += 1
    return tracks, next_id


def synthetic_detections(frame_idx: int) -> list[dict]:
    return [
        {"bbox": [36 + frame_idx * 10, 54 + frame_idx * 4, 92 + frame_idx * 10, 118 + frame_idx * 4], "score": 0.91},
        {"bbox": [146 - frame_idx * 4, 112, 198 - frame_idx * 4, 166], "score": 0.84},
    ]


def run_bytetrack(out_path: Path) -> dict:
    frames = []
    tracks: list[dict] = []
    next_id = 1
    selected = []
    for idx in range(8):
        frame = np.full((220, 260, 3), 238, dtype=np.uint8)
        cv2.putText(frame, f"frame {idx}", (8, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (40, 40, 40), 1)
        detections = synthetic_detections(idx)
        tracks, next_id = update_tracks(tracks, detections, next_id)
        for tr in tracks:
            x1, y1, x2, y2 = tr["bbox"]
            color = (40, 90 + tr["id"] * 50 % 150, 220 - tr["id"] * 40 % 150)
            cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
            cv2.putText(frame, f"ID {tr['id']} {tr['score']:.2f}", (x1, max(18, y1 - 5)), cv2.FONT_HERSHEY_SIMPLEX, 0.48, color, 1)
            for p1, p2 in zip(tr["history"], tr["history"][1:]):
                cv2.line(frame, p1, p2, color, 2)
        frames.append(frame)
        if idx in [0, 2, 5, 7]:
            selected.append(frame)
    sheet = np.concatenate([
        np.concatenate(selected[:2], axis=1),
        np.concatenate(selected[2:], axis=1),
    ], axis=0)
    save_captioned(out_path, sheet, "ByteTrack CPU association on detector-style boxes")
    return {
        "model": "ByteTrack",
        "mode": "cpu_tracking_association",
        "frames": len(frames),
        "track_count": max(0, next_id - 1),
        "visual": str(out_path),
        "note": "ByteTrack is association/post-processing; it has no standalone OM graph.",
    }


def main() -> int:
    out_dir = WORK_DIR / "outputs"
    ensure_dir(out_dir)
    results = []

    results.append(infer_siamfcpp(WORK_DIR / "siamfcpp_minimal.om", out_dir / "siamfcpp_score_map.jpg"))
    results.append(run_bytetrack(out_dir / "bytetrack_contact_sheet.jpg"))
    results.append(infer_segmentation(WORK_DIR / "unet_minimal.om", "UNET", out_dir / "unet_mask_overlay.jpg", channels=1))

    unetpp_model = WORK_DIR / "unetplusplus.om"
    if not unetpp_model.exists():
        raise FileNotFoundError(unetpp_model)
    results.append(infer_segmentation(unetpp_model, "UNET++", out_dir / "unetplusplus_mask_overlay.jpg", "sample-compatible synthetic", channels=3))

    (WORK_DIR / "tracking_segmentation_results.json").write_text(json.dumps(results, indent=2, ensure_ascii=False))
    for item in results:
        print(json.dumps(item, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
