from __future__ import annotations

import json
from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import AnnotationTask, DatasetImage, User
from app.dependencies import get_current_user
from app.services.resource_access import require_dataset_read

from .datasets import _resolve_dataset

router = APIRouter()


# ============================================================
# 辅助函数
# ============================================================


def _median(sorted_vals: list[float]) -> float:
    if not sorted_vals:
        return 0
    mid = len(sorted_vals) // 2
    if len(sorted_vals) % 2 == 0:
        return (sorted_vals[mid - 1] + sorted_vals[mid]) / 2
    return sorted_vals[mid]


def _quantile(sorted_vals: list[float], q: float) -> float:
    if not sorted_vals:
        return 0
    pos = (len(sorted_vals) - 1) * q
    base = int(pos)
    rest = pos - base
    a = sorted_vals[base]
    b = sorted_vals[min(base + 1, len(sorted_vals) - 1)]
    return a + rest * (b - a)


def _extract_annotation_details(annotation: dict[str, Any] | None) -> dict[str, Any]:
    """从标注 JSON 中提取类名列表、标注包围盒、图片尺寸。"""
    if not annotation:
        return {"classes": [], "bboxes": [], "width": None, "height": None}

    classes: list[str] = []
    bboxes: list[tuple[float, float, float, float]] = []
    width = annotation.get("width")
    height = annotation.get("height")

    for item in annotation.get("result", []):
        if not isinstance(item, dict):
            continue
        value = item.get("value", {})
        if not isinstance(value, dict):
            continue
        orig_w = item.get("original_width") or width
        orig_h = item.get("original_height") or height

        # 提取类名
        raw_label = (
            value.get("polygonlabels")
            or value.get("rectanglelabels")
            or value.get("label")
            or value.get("labels")
        )
        if isinstance(raw_label, list) and raw_label:
            label = str(raw_label[0])
        elif isinstance(raw_label, str) and raw_label:
            label = raw_label
        else:
            label = "unknown"
        classes.append(label)

        # 提取包围盒（支持多边形和矩形），用于面积型热力图
        if orig_w and orig_h:
            w = float(orig_w)
            h = float(orig_h)
            # 多边形包围盒
            points = value.get("points")
            if isinstance(points, list) and points:
                min_x, min_y = float("inf"), float("inf")
                max_x, max_y = float("-inf"), float("-inf")
                valid = False
                for pt in points:
                    if isinstance(pt, (list, tuple)) and len(pt) >= 2:
                        x = (float(pt[0]) / 100) * w
                        y = (float(pt[1]) / 100) * h
                        if x < min_x:
                            min_x = x
                        if y < min_y:
                            min_y = y
                        if x > max_x:
                            max_x = x
                        if y > max_y:
                            max_y = y
                        valid = True
                if valid:
                    bboxes.append((min_x, min_y, max_x, max_y))
            # 矩形包围盒（x/y/width/height 格式）
            elif (
                "x" in value and "y" in value and "width" in value and "height" in value
            ):
                rx = (float(value["x"]) / 100) * w
                ry = (float(value["y"]) / 100) * h
                rw = (float(value["width"]) / 100) * w
                rh = (float(value["height"]) / 100) * h
                bboxes.append((rx, ry, rx + rw, ry + rh))
            # 矩形包围盒（x1/y1/x2/y2 格式）
            elif "x1" in value and "y1" in value and "x2" in value and "y2" in value:
                bx1 = (float(value["x1"]) / 100) * w
                by1 = (float(value["y1"]) / 100) * h
                bx2 = (float(value["x2"]) / 100) * w
                by2 = (float(value["y2"]) / 100) * h
                bboxes.append((bx1, by1, bx2, by2))

    return {
        "classes": classes,
        "bboxes": bboxes,
        "width": width,
        "height": height,
    }


# ============================================================
# 数据分析端点
# ============================================================


@router.get("/{dataset_id}/analytics")
def get_dataset_analytics(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project_slug: str | None = Query(None),
) -> dict:
    """返回数据集的完整分析统计（从数据库实时计算）。"""
    d = _resolve_dataset(
        db, dataset_id=dataset_id, project_slug=project_slug, user=user
    )
    require_dataset_read(db, user, d)

    imgs = (
        db.execute(
            select(DatasetImage)
            .where(DatasetImage.dataset_id == d.id)
            .order_by(DatasetImage.created_at.desc())
        )
        .scalars()
        .all()
    )
    tasks = (
        db.execute(select(AnnotationTask).where(AnnotationTask.dataset_id == d.id))
        .scalars()
        .all()
    )
    task_by_image: dict[str, AnnotationTask] = {t.image_id: t for t in tasks}

    image_count = len(imgs)
    annotation_count = 0
    missing_annotations = 0
    null_examples = 0
    mp_list: list[float] = []
    width_list: list[int] = []
    height_list: list[int] = []
    class_map: dict[str, dict[str, int]] = {}
    ann_per_image: list[int] = []
    heatmap_cells: dict[str, int] = {}
    cell_image_map: dict[str, list[str]] = {}
    heatmap_has_data = False
    scatter_points: list[dict[str, Any]] = []

    for img in imgs:
        task = task_by_image.get(img.id)
        ann_json = None
        if task and task.annotation_json:
            try:
                ann_json = json.loads(task.annotation_json)
            except json.JSONDecodeError:
                pass

        details = _extract_annotation_details(ann_json)
        classes = details["classes"]
        bboxes = details["bboxes"]
        ann_w = details["width"]
        ann_h = details["height"]

        ann_count = len(classes)
        annotation_count += ann_count
        ann_per_image.append(ann_count)

        if ann_count == 0:
            if task and task.status == "completed":
                null_examples += 1
            else:
                missing_annotations += 1

        split = (img.split or "").strip()

        # 图片尺寸（优先从标注数据获取）
        if ann_w and ann_h and int(ann_w) > 0 and int(ann_h) > 0:
            w, h = int(ann_w), int(ann_h)
            width_list.append(w)
            height_list.append(h)
            mp_list.append((w * h) / 1_000_000)

            scatter_points.append(
                {
                    "width": w,
                    "height": h,
                    "imageId": img.id,
                    "imageName": img.filename,
                    "split": split,
                }
            )

        # 类别统计（按 split）
        for label in classes:
            entry = class_map.get(
                label, {"name": label, "count": 0, "train": 0, "valid": 0, "test": 0}
            )
            entry["count"] += 1
            if split == "train":
                entry["train"] += 1
            elif split == "val":
                entry["valid"] += 1
            elif split == "test":
                entry["test"] += 1
            class_map[label] = entry

        # 热力图 — 面积型：标注包围盒覆盖的所有网格单元都计数
        if bboxes and ann_w and ann_h:
            heatmap_has_data = True
            img_w = float(ann_w)
            img_h = float(ann_h)
            GRID = 50
            seen_cells: set[str] = set()  # deduplicate per image
            for bx1, by1, bx2, by2 in bboxes:
                col_min = max(0, int((bx1 / img_w) * GRID))
                col_max = min(GRID - 1, int((bx2 / img_w) * GRID))
                row_min = max(0, int((by1 / img_h) * GRID))
                row_max = min(GRID - 1, int((by2 / img_h) * GRID))
                for col in range(col_min, col_max + 1):
                    for row in range(row_min, row_max + 1):
                        key = f"{col},{row}"
                        heatmap_cells[key] = heatmap_cells.get(key, 0) + 1
                        seen_cells.add(key)
            for key in seen_cells:
                cell_image_map.setdefault(key, []).append(img.id)

    # 统计计算
    avg_ann_per_image = annotation_count / image_count if image_count > 0 else 0
    sorted_mp = sorted(mp_list)
    sorted_w = sorted(width_list)
    sorted_h = sorted(height_list)

    avg_mp = sum(mp_list) / len(mp_list) if mp_list else 0
    min_mp = sorted_mp[0] if sorted_mp else 0
    max_mp = sorted_mp[-1] if sorted_mp else 0
    median_w = round(_median([float(x) for x in sorted_w]))
    median_h = round(_median([float(x) for x in sorted_h]))
    median_ratio_val = median_w / median_h if median_w > 0 and median_h > 0 else 1
    median_ratio = (
        "tall"
        if median_ratio_val < 0.9
        else ("wide" if median_ratio_val > 1.1 else "square")
    )

    # 尺寸桶（Roboflow 术语：tiny/small/medium/large/jumbo）
    _SIZE_BUCKETS = [
        (0.25, "tiny"),
        (0.5, "small"),
        (1, "medium"),
        (2, "large"),
        (float("inf"), "jumbo"),
    ]
    size_buckets: dict[str, int] = {}
    for mp in mp_list:
        for threshold, label in _SIZE_BUCKETS:
            if mp < threshold:
                size_buckets[label] = size_buckets.get(label, 0) + 1
                break
    mp_denom = len(mp_list) or 1
    # 固定顺序：tiny → small → medium → large → jumbo
    sizes = [
        {
            "label": lbl,
            "count": size_buckets.get(lbl, 0),
            "percentage": round((size_buckets.get(lbl, 0) / mp_denom) * 100, 1),
        }
        for _, lbl in _SIZE_BUCKETS
        if size_buckets.get(lbl, 0) > 0
    ]

    # 宽高比桶（Roboflow 术语：tall / square / wide，全小写）
    ratio_buckets: dict[str, int] = {}
    for i in range(len(width_list)):
        w, h_val = width_list[i], height_list[i]
        r = w / h_val if h_val > 0 else 1
        if r < 0.9:
            lbl = "tall"
        elif r > 1.1:
            lbl = "wide"
        else:
            lbl = "square"
        ratio_buckets[lbl] = ratio_buckets.get(lbl, 0) + 1
    ratio_denom = len(width_list) or 1
    aspect_ratios = [
        {"label": lbl, "count": cnt, "percentage": round((cnt / ratio_denom) * 100, 1)}
        for lbl, cnt in ratio_buckets.items()
    ]

    # 标注数量直方图
    hist_map: dict[int, int] = {}
    for c in ann_per_image:
        hist_map[c] = hist_map.get(c, 0) + 1
    max_ann = max(ann_per_image) if ann_per_image else 0
    annotation_histogram = [
        {"annotationCount": i, "frequency": hist_map.get(i, 0)}
        for i in range(max_ann + 1)
    ]

    classes_list = sorted(class_map.values(), key=lambda x: x["count"], reverse=True)

    # 热力图数据
    heatmap = None
    if heatmap_has_data:
        cells = []
        for key, count in heatmap_cells.items():
            col_str, row_str = key.split(",")
            cells.append({"col": int(col_str), "row": int(row_str), "count": count})
        heat_counts = sorted(c["count"] for c in cells)
        heatmap = {
            "cells": cells,
            "cols": 50,
            "rows": 50,
            "cellImageMap": cell_image_map,
            "legend": {
                "min": heat_counts[0] if heat_counts else 0,
                "q1": round(_quantile(heat_counts, 0.25)),
                "median": round(_quantile(heat_counts, 0.5)),
                "q3": round(_quantile(heat_counts, 0.75)),
                "max": heat_counts[-1] if heat_counts else 0,
            },
        }

    return {
        "ok": True,
        "data": {
            "datasetId": d.id,
            "generatedAt": datetime.now().strftime("%Y/%m/%d %H:%M:%S"),
            "imageCount": image_count,
            "annotationCount": annotation_count,
            "avgAnnotationsPerImage": round(avg_ann_per_image, 1),
            "classCount": len(class_map),
            "missingAnnotations": missing_annotations,
            "nullExamples": null_examples,
            "avgImageSizeMP": round(avg_mp, 2),
            "minImageSizeMP": round(min_mp, 2),
            "maxImageSizeMP": round(max_mp, 2),
            "medianWidth": int(median_w),
            "medianHeight": int(median_h),
            "medianRatio": median_ratio,
            "classes": classes_list,
            "sizes": sizes,
            "aspectRatios": aspect_ratios,
            "annotationHistogram": annotation_histogram,
            "heatmap": heatmap,
            "scatterPoints": scatter_points,
        },
    }
