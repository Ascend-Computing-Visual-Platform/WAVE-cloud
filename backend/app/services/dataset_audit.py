"""Shared dataset analytics used by REST, built-in Agent, and MCP."""

from __future__ import annotations

import hashlib
import json
import math
from collections import Counter, defaultdict
from collections.abc import Collection
from datetime import datetime, timezone
from statistics import median
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import AnnotationTask, Dataset, DatasetImage

MAX_SCATTER_POINTS = 500
MAX_CLASS_ROWS = 100
MAX_HISTOGRAM_ROWS = 100
MAX_DUPLICATE_GROUPS = 20
MAX_DUPLICATE_IMAGE_IDS = 20
MAX_HEATMAP_IMAGE_IDS_PER_CELL = 50


def _finite_number(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return number if math.isfinite(number) else None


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
    width = _finite_number(annotation.get("width"))
    height = _finite_number(annotation.get("height"))
    malformed_items = 0
    result = annotation.get("result", [])
    if not isinstance(result, list):
        return {
            "labels": [],
            "boxes": [],
            "width": width,
            "height": height,
            "error": "invalid_annotation_result",
        }
    for item in result:
        if not isinstance(item, dict) or not isinstance(item.get("value"), dict):
            malformed_items += 1
            continue
        value = item["value"]
        original_width = _finite_number(item.get("original_width")) or width
        original_height = _finite_number(item.get("original_height")) or height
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
        if (
            original_width is None
            or original_height is None
            or original_width <= 0
            or original_height <= 0
        ):
            malformed_items += 1
            continue
        image_width = original_width
        image_height = original_height
        points = value.get("points")
        if isinstance(points, list) and points:
            valid_points: list[tuple[float, float]] = []
            for point in points:
                if not isinstance(point, (list, tuple)) or len(point) < 2:
                    malformed_items += 1
                    continue
                point_x = _finite_number(point[0])
                point_y = _finite_number(point[1])
                if point_x is None or point_y is None:
                    malformed_items += 1
                    continue
                valid_points.append((point_x, point_y))
            if valid_points:
                xs = [(x / 100) * image_width for x, _ in valid_points]
                ys = [(y / 100) * image_height for _, y in valid_points]
                boxes.append((min(xs), min(ys), max(xs), max(ys)))
            else:
                malformed_items += 1
        elif all(field in value for field in ("x", "y", "width", "height")):
            numbers = [
                _finite_number(value[field]) for field in ("x", "y", "width", "height")
            ]
            if any(number is None for number in numbers):
                malformed_items += 1
            else:
                x, y, raw_width, raw_height = numbers
                assert x is not None and y is not None
                assert raw_width is not None and raw_height is not None
                x1 = x / 100 * image_width
                y1 = y / 100 * image_height
                box_width = raw_width / 100 * image_width
                box_height = raw_height / 100 * image_height
                boxes.append((x1, y1, x1 + box_width, y1 + box_height))
        elif all(field in value for field in ("x1", "y1", "x2", "y2")):
            numbers = [
                _finite_number(value[field]) for field in ("x1", "y1", "x2", "y2")
            ]
            if any(number is None for number in numbers):
                malformed_items += 1
            else:
                x1, y1, x2, y2 = numbers
                assert x1 is not None and y1 is not None
                assert x2 is not None and y2 is not None
                boxes.append(
                    (
                        x1 / 100 * image_width,
                        y1 / 100 * image_height,
                        x2 / 100 * image_width,
                        y2 / 100 * image_height,
                    )
                )
        else:
            malformed_items += 1
    return {
        "labels": labels,
        "boxes": boxes,
        "width": width,
        "height": height,
        "error": "invalid_annotation_values" if malformed_items else None,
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
    task_query = select(AnnotationTask).where(AnnotationTask.dataset_id == dataset.id)
    if normalized_image_ids is not None:
        task_query = task_query.where(AnnotationTask.image_id.in_(normalized_image_ids))
    tasks = list(db.execute(task_query).scalars().all())
    task_by_image = {task.image_id: task for task in tasks}

    split_counts: Counter[str] = Counter()
    valid_box_counts_by_split: Counter[str] = Counter()
    class_counts: Counter[str] = Counter()
    class_split_counts: dict[str, Counter[str]] = defaultdict(Counter)
    filename_group_counts: Counter[str] = Counter()
    filename_group_samples: dict[str, list[str]] = defaultdict(list)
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
        filename_key = image.filename.casefold()
        filename_group_counts[filename_key] += 1
        if len(filename_group_samples[filename_key]) < MAX_DUPLICATE_IMAGE_IDS:
            filename_group_samples[filename_key].append(image.id)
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
            if len(scatter_points) < MAX_SCATTER_POINTS:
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
                valid_box_counts_by_split[split] += 1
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
                if len(heatmap_image_map[key]) < MAX_HEATMAP_IMAGE_IDS_PER_CELL:
                    heatmap_image_map[key].append(image.id)

    duplicate_filename_groups = [
        {
            "filename_hash": hashlib.sha256(name.encode()).hexdigest()[:12],
            "image_ids": filename_group_samples[name],
            "count": count,
            "image_ids_truncated": count > len(filename_group_samples[name]),
        }
        for name, count in filename_group_counts.items()
        if count > 1
    ][:MAX_DUPLICATE_GROUPS]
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
        "valid_detection_boxes": {
            "train": valid_box_counts_by_split["train"],
            "valid": valid_box_counts_by_split["val"],
            "test": valid_box_counts_by_split["test"],
            "total": sum(valid_box_counts_by_split.values()),
        },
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
    for split, label in (("train", "训练集"), ("val", "验证集")):
        if split_counts.get(split, 0) and valid_box_counts_by_split[split] == 0:
            findings.append(
                {
                    "severity": "error",
                    "code": "missing_detection_boxes",
                    "split": split,
                    "message": f"{label}没有有效检测框。",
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
            for label, count in class_counts.most_common(MAX_CLASS_ROWS)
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
            {"annotationCount": count, "frequency": frequency}
            for count, frequency in sorted(annotation_histogram_counts.items())[
                :MAX_HISTOGRAM_ROWS
            ]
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
        "outputLimits": {
            "scatter_points": MAX_SCATTER_POINTS,
            "class_rows": MAX_CLASS_ROWS,
            "histogram_rows": MAX_HISTOGRAM_ROWS,
            "duplicate_groups": MAX_DUPLICATE_GROUPS,
            "duplicate_image_ids_per_group": MAX_DUPLICATE_IMAGE_IDS,
            "heatmap_image_ids_per_cell": MAX_HEATMAP_IMAGE_IDS_PER_CELL,
        },
        "truncatedFields": [
            name
            for name, truncated in (
                ("scatterPoints", len(dimensions) > len(scatter_points)),
                ("classes", len(class_counts) > MAX_CLASS_ROWS),
                (
                    "annotationHistogram",
                    len(annotation_histogram_counts) > MAX_HISTOGRAM_ROWS,
                ),
                (
                    "duplicateFilenameGroups",
                    sum(1 for count in filename_group_counts.values() if count > 1)
                    > MAX_DUPLICATE_GROUPS,
                ),
            )
            if truncated
        ],
    }
