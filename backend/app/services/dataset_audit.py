"""Shared dataset analytics used by REST, built-in Agent, and MCP."""

from __future__ import annotations

import hashlib
import json
from collections import Counter, defaultdict
from collections.abc import Collection
from datetime import datetime, timezone
from statistics import median
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import AnnotationTask, Dataset, DatasetImage


def _annotation_details(raw: str | None) -> dict[str, Any]:
    if not raw:
        return {"labels": [], "boxes": [], "width": None, "height": None, "error": None}
    try:
        annotation = json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return {
            "labels": [],
            "boxes": [],
            "width": None,
            "height": None,
            "error": "invalid_annotation_json",
        }
    if not isinstance(annotation, dict):
        return {
            "labels": [],
            "boxes": [],
            "width": None,
            "height": None,
            "error": "invalid_annotation_shape",
        }

    labels: list[str] = []
    boxes: list[tuple[float, float, float, float]] = []
    width = annotation.get("width")
    height = annotation.get("height")
    for item in annotation.get("result", []):
        if not isinstance(item, dict) or not isinstance(item.get("value"), dict):
            continue
        value = item["value"]
        original_width = item.get("original_width") or width
        original_height = item.get("original_height") or height
        raw_label = (
            value.get("polygonlabels")
            or value.get("rectanglelabels")
            or value.get("label")
            or value.get("labels")
        )
        if isinstance(raw_label, list) and raw_label:
            labels.append(str(raw_label[0]))
        elif isinstance(raw_label, str) and raw_label:
            labels.append(raw_label)
        else:
            labels.append("unknown")
        if not original_width or not original_height:
            continue
        image_width = float(original_width)
        image_height = float(original_height)
        points = value.get("points")
        if isinstance(points, list) and points:
            valid_points = [
                (float(point[0]), float(point[1]))
                for point in points
                if isinstance(point, (list, tuple)) and len(point) >= 2
            ]
            if valid_points:
                xs = [(x / 100) * image_width for x, _ in valid_points]
                ys = [(y / 100) * image_height for _, y in valid_points]
                boxes.append((min(xs), min(ys), max(xs), max(ys)))
        elif all(field in value for field in ("x", "y", "width", "height")):
            x1 = float(value["x"]) / 100 * image_width
            y1 = float(value["y"]) / 100 * image_height
            box_width = float(value["width"]) / 100 * image_width
            box_height = float(value["height"]) / 100 * image_height
            boxes.append((x1, y1, x1 + box_width, y1 + box_height))
        elif all(field in value for field in ("x1", "y1", "x2", "y2")):
            boxes.append(
                (
                    float(value["x1"]) / 100 * image_width,
                    float(value["y1"]) / 100 * image_height,
                    float(value["x2"]) / 100 * image_width,
                    float(value["y2"]) / 100 * image_height,
                )
            )
    return {
        "labels": labels,
        "boxes": boxes,
        "width": width,
        "height": height,
        "error": None,
    }


def _quantile(values: list[int], q: float) -> int:
    if not values:
        return 0
    ordered = sorted(values)
    position = (len(ordered) - 1) * q
    low = int(position)
    high = min(low + 1, len(ordered) - 1)
    return round(ordered[low] + (ordered[high] - ordered[low]) * (position - low))


def compute_dataset_audit(
    db: Session,
    dataset: Dataset,
    *,
    image_ids: Collection[str] | None = None,
) -> dict[str, Any]:
    """Compute bounded, reproducible checks from persisted WAVE data."""

    image_query = select(DatasetImage).where(DatasetImage.dataset_id == dataset.id)
    normalized_image_ids = (
        {str(image_id) for image_id in image_ids} if image_ids is not None else None
    )
    if normalized_image_ids is not None:
        image_query = image_query.where(DatasetImage.id.in_(normalized_image_ids))
    images = list(
        db.execute(image_query.order_by(DatasetImage.created_at.desc())).scalars().all()
    )
    tasks = list(
        db.execute(
            select(AnnotationTask).where(AnnotationTask.dataset_id == dataset.id)
        )
        .scalars()
        .all()
    )
    task_by_image = {task.image_id: task for task in tasks}

    split_counts: Counter[str] = Counter()
    class_counts: Counter[str] = Counter()
    class_split_counts: dict[str, Counter[str]] = defaultdict(Counter)
    filename_groups: dict[str, list[str]] = defaultdict(list)
    dimensions: list[tuple[int, int]] = []
    annotation_histogram_counts: Counter[int] = Counter()
    scatter_points: list[dict[str, Any]] = []
    heatmap_counts: Counter[str] = Counter()
    heatmap_image_map: dict[str, list[str]] = defaultdict(list)
    missing_annotations = 0
    empty_annotations = 0
    completed_tasks = 0
    annotation_count = 0
    invalid_boxes = 0
    small_boxes = 0
    measured_boxes = 0
    invalid_annotation_json = 0

    for image in images:
        split = (image.split or "unassigned").strip().lower()
        if split in {"valid", "validation"}:
            split = "val"
        split_counts[split] += 1
        filename_groups[image.filename.casefold()].append(image.id)
        task = task_by_image.get(image.id)
        if task and task.status == "completed":
            completed_tasks += 1
        details = _annotation_details(task.annotation_json if task else None)
        if details["error"]:
            invalid_annotation_json += 1
        labels: list[str] = details["labels"]
        boxes: list[tuple[float, float, float, float]] = details["boxes"]
        annotation_count += len(labels)
        annotation_histogram_counts[len(labels)] += 1
        if not labels:
            if task and task.status == "completed":
                empty_annotations += 1
            else:
                missing_annotations += 1
        for label in labels:
            class_counts[label] += 1
            class_split_counts[label][split] += 1

        width = details["width"]
        height = details["height"]
        if width and height and float(width) > 0 and float(height) > 0:
            image_width, image_height = int(width), int(height)
            dimensions.append((image_width, image_height))
            scatter_points.append(
                {
                    "width": image_width,
                    "height": image_height,
                    "imageId": image.id,
                    "imageName": image.filename,
                    "split": split,
                }
            )
            seen_cells: set[str] = set()
            for x1, y1, x2, y2 in boxes:
                measured_boxes += 1
                box_width, box_height = x2 - x1, y2 - y1
                if (
                    box_width <= 0
                    or box_height <= 0
                    or x1 < 0
                    or y1 < 0
                    or x2 > image_width
                    or y2 > image_height
                ):
                    invalid_boxes += 1
                    continue
                if (box_width * box_height) / (image_width * image_height) < 0.01:
                    small_boxes += 1
                for column in range(
                    max(0, int(x1 / image_width * 50)),
                    min(49, int(x2 / image_width * 50)) + 1,
                ):
                    for row in range(
                        max(0, int(y1 / image_height * 50)),
                        min(49, int(y2 / image_height * 50)) + 1,
                    ):
                        key = f"{column},{row}"
                        heatmap_counts[key] += 1
                        seen_cells.add(key)
            for key in seen_cells:
                heatmap_image_map[key].append(image.id)

    duplicate_filename_groups = [
        {
            "filename_hash": hashlib.sha256(name.encode()).hexdigest()[:12],
            "image_ids": ids,
        }
        for name, ids in filename_groups.items()
        if len(ids) > 1
    ][:20]
    image_count = len(images)
    labeled_images = image_count - missing_annotations
    completion_rate = (
        round(completed_tasks / image_count * 100, 2) if image_count else 0.0
    )
    imbalance_ratio = None
    if class_counts:
        smallest = min(class_counts.values())
        imbalance_ratio = (
            round(max(class_counts.values()) / smallest, 2) if smallest else None
        )
    measured_checks = {
        "annotation_completion_rate": completion_rate,
        "invalid_boxes": invalid_boxes,
        "small_object_ratio": (
            round(small_boxes / measured_boxes, 4) if measured_boxes else None
        ),
        "class_imbalance_ratio": imbalance_ratio,
        "duplicate_filename_groups": len(duplicate_filename_groups),
    }
    not_measured = [
        "content_hash_split_leakage",
        "visual_near_duplicates",
        "image_blur",
        "label_accuracy",
    ]
    findings: list[dict[str, Any]] = []
    if not image_count:
        findings.append(
            {
                "severity": "error",
                "code": "empty_dataset",
                "message": "数据集没有图片。",
            }
        )
    if missing_annotations:
        findings.append(
            {
                "severity": "warning",
                "code": "missing_annotations",
                "count": missing_annotations,
                "message": f"{missing_annotations} 张图片尚无完成标注。",
            }
        )
    if invalid_boxes or invalid_annotation_json:
        findings.append(
            {
                "severity": "error",
                "code": "invalid_annotations",
                "count": invalid_boxes + invalid_annotation_json,
                "message": "存在无效标注 JSON 或越界/非正面积标注框。",
            }
        )
    if imbalance_ratio is not None and imbalance_ratio >= 10:
        findings.append(
            {
                "severity": "warning",
                "code": "extreme_class_imbalance",
                "ratio": imbalance_ratio,
                "message": "最大类别与最小类别数量差距达到 10 倍以上。",
            }
        )
    if split_counts.get("train", 0) == 0 or split_counts.get("val", 0) == 0:
        findings.append(
            {
                "severity": "error",
                "code": "invalid_train_validation_split",
                "message": "训练集和验证集都必须包含图片。",
            }
        )

    widths = [item[0] for item in dimensions]
    heights = [item[1] for item in dimensions]
    megapixels = [width * height / 1_000_000 for width, height in dimensions]
    size_limits = (
        (0.25, "tiny"),
        (0.5, "small"),
        (1.0, "medium"),
        (2.0, "large"),
        (float("inf"), "jumbo"),
    )
    size_counts: Counter[str] = Counter()
    for value in megapixels:
        for maximum, label in size_limits:
            if value < maximum:
                size_counts[label] += 1
                break
    ratio_counts: Counter[str] = Counter()
    for width, height in dimensions:
        ratio = width / height
        ratio_counts[
            "tall" if ratio < 0.9 else "wide" if ratio > 1.1 else "square"
        ] += 1
    heat_values = list(heatmap_counts.values())

    return {
        "datasetId": dataset.id,
        "datasetName": dataset.name,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "imageCount": image_count,
        "annotationCount": annotation_count,
        "avgAnnotationsPerImage": (
            round(annotation_count / image_count, 1) if image_count else 0.0
        ),
        "classCount": len(class_counts),
        "missingAnnotations": missing_annotations,
        "nullExamples": empty_annotations,
        "labeledImageCount": labeled_images,
        "annotationCompletionRate": completion_rate,
        "splitCounts": dict(split_counts),
        "measuredChecks": measured_checks,
        "notMeasured": not_measured,
        "findings": findings,
        "duplicateFilenameGroups": duplicate_filename_groups,
        "avgImageSizeMP": (
            round(sum(megapixels) / len(megapixels), 2) if megapixels else 0.0
        ),
        "minImageSizeMP": round(min(megapixels), 2) if megapixels else 0.0,
        "maxImageSizeMP": round(max(megapixels), 2) if megapixels else 0.0,
        "medianWidth": round(median(widths)) if widths else 0,
        "medianHeight": round(median(heights)) if heights else 0,
        "medianRatio": (
            "tall"
            if widths and median(widths) / median(heights) < 0.9
            else (
                "wide"
                if widths and median(widths) / median(heights) > 1.1
                else "square"
            )
        ),
        "classes": [
            {
                "name": label,
                "count": count,
                "train": class_split_counts[label]["train"],
                "valid": class_split_counts[label]["val"],
                "test": class_split_counts[label]["test"],
            }
            for label, count in class_counts.most_common()
        ],
        "sizes": [
            {
                "label": label,
                "count": size_counts[label],
                "percentage": round(size_counts[label] / len(dimensions) * 100, 1),
            }
            for _, label in size_limits
            if size_counts[label]
        ],
        "aspectRatios": [
            {
                "label": label,
                "count": count,
                "percentage": round(count / len(dimensions) * 100, 1),
            }
            for label, count in ratio_counts.items()
        ],
        "annotationHistogram": [
            {"annotationCount": count, "frequency": annotation_histogram_counts[count]}
            for count in range(max(annotation_histogram_counts, default=-1) + 1)
        ],
        "heatmap": (
            {
                "cells": [
                    {
                        "col": int(key.split(",")[0]),
                        "row": int(key.split(",")[1]),
                        "count": count,
                    }
                    for key, count in heatmap_counts.items()
                ],
                "cols": 50,
                "rows": 50,
                "cellImageMap": dict(heatmap_image_map),
                "legend": {
                    "min": min(heat_values),
                    "q1": _quantile(heat_values, 0.25),
                    "median": _quantile(heat_values, 0.5),
                    "q3": _quantile(heat_values, 0.75),
                    "max": max(heat_values),
                },
            }
            if heat_values
            else None
        ),
        "scatterPoints": scatter_points,
    }
