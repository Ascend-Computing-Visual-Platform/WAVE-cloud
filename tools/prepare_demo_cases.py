#!/usr/bin/env python3
"""Audit six local demo datasets and generate reproducible implementation materials.

The command is deliberately source-preserving: it reads the datasets and writes
manifests/contracts under the repository, but never mutates the source roots.
"""

from __future__ import annotations

import argparse
import copy
import csv
import hashlib
import json
import os
import random
import sys
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Iterable


REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CONFIG = REPO_ROOT / "demo_cases" / "cases.json"
DEFAULT_OUTPUT = REPO_ROOT / "artifacts" / "demo-readiness" / "generated"
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff"}
MANIFEST_COLUMNS = [
    "case_id",
    "split",
    "image",
    "target",
    "group",
    "annotation_count",
    "class_name",
]


def load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=2)
        handle.write("\n")


def write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.rstrip() + "\n", encoding="utf-8", newline="\n")


def portable(path: Path, root: Path) -> str:
    try:
        return path.resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return path.as_posix()


def image_files(root: Path) -> list[Path]:
    if not root.exists():
        return []
    return sorted(
        path for path in root.rglob("*") if path.is_file() and path.suffix.lower() in IMAGE_SUFFIXES
    )


def add_check(
    checks: list[dict[str, Any]],
    code: str,
    ok: bool,
    evidence: Any,
    *,
    severity: str = "error",
    action: str | None = None,
) -> None:
    item: dict[str, Any] = {
        "code": code,
        "ok": bool(ok),
        "severity": severity,
        "evidence": evidence,
    }
    if action:
        item["action"] = action
    checks.append(item)


def fixed_split(items: Iterable[Any], ratios: list[float], seed: int) -> dict[str, list[Any]]:
    values = list(items)
    random.Random(seed).shuffle(values)
    train_end = int(len(values) * ratios[0])
    val_end = train_end + int(len(values) * ratios[1])
    return {"train": values[:train_end], "val": values[train_end:val_end], "test": values[val_end:]}


def manifest_fingerprint(rows: list[dict[str, Any]]) -> str:
    canonical = "\n".join(
        "|".join(str(row.get(column, "")) for column in MANIFEST_COLUMNS)
        for row in sorted(rows, key=lambda row: (row["split"], row["image"]))
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def parse_yolo_label(path: Path, class_count: int) -> tuple[int, Counter[int], int]:
    counts: Counter[int] = Counter()
    invalid = 0
    if not path.exists():
        return 0, counts, 1
    total = 0
    try:
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return 0, counts, 1
    for line in lines:
        if not line.strip():
            continue
        fields = line.split()
        try:
            class_id = int(float(fields[0]))
            values = [float(value) for value in fields[1:]]
        except (ValueError, IndexError):
            invalid += 1
            continue
        if class_id < 0 or class_id >= class_count or len(values) < 4:
            invalid += 1
            continue
        counts[class_id] += 1
        total += 1
    return total, counts, invalid


def resolve_root(case: dict[str, Any], overrides: dict[str, Path]) -> Path:
    if case["id"] in overrides:
        return overrides[case["id"]]
    env_value = os.environ.get(case["root_env"])
    return Path(env_value if env_value else case["default_root"])


def audit_yolo_split_files(case: dict[str, Any], root: Path) -> tuple[list[dict[str, Any]], dict[str, Any], list[dict[str, Any]]]:
    rows: list[dict[str, Any]] = []
    checks: list[dict[str, Any]] = []
    class_counts: Counter[int] = Counter()
    seen: dict[str, str] = {}
    duplicate_splits: list[str] = []
    missing_images = missing_labels = invalid_labels = 0
    split_counts: Counter[str] = Counter()
    for split in ("train", "val", "test"):
        split_file = root / "splits" / f"{split}.txt"
        add_check(checks, f"split-{split}-exists", split_file.exists(), portable(split_file, root))
        if not split_file.exists():
            continue
        for raw in split_file.read_text(encoding="utf-8-sig", errors="replace").splitlines():
            value = raw.strip()
            if not value:
                continue
            image = Path(value)
            if not image.is_absolute():
                image = root / image
            label = root / "labels" / f"{image.stem}.txt"
            image_key = portable(image, root).lower()
            if image_key in seen and seen[image_key] != split:
                duplicate_splits.append(image_key)
            seen[image_key] = split
            if not image.exists():
                missing_images += 1
            if not label.exists():
                missing_labels += 1
            annotation_count, labels, invalid = parse_yolo_label(label, len(case["classes"]))
            class_counts.update(labels)
            invalid_labels += invalid
            split_counts[split] += 1
            rows.append({
                "case_id": case["id"], "split": split, "image": portable(image, root),
                "target": portable(label, root), "group": "", "annotation_count": annotation_count,
                "class_name": "",
            })
    source_images = image_files(root / "images")
    add_check(checks, "images-present", bool(source_images), len(source_images))
    add_check(checks, "all-manifest-images-exist", missing_images == 0, missing_images)
    add_check(checks, "all-manifest-labels-exist", missing_labels == 0, missing_labels)
    add_check(checks, "valid-yolo-labels", invalid_labels == 0, invalid_labels)
    add_check(checks, "split-disjoint", not duplicate_splits, len(duplicate_splits))
    unreferenced = len(source_images) - len(seen)
    add_check(checks, "all-source-images-referenced", unreferenced == 0, unreferenced, severity="warning")
    stats = {
        "samples": len(rows), "source_images": len(source_images), "split_counts": dict(split_counts),
        "annotation_counts": {case["classes"][key]: value for key, value in sorted(class_counts.items())},
        "unreferenced_source_images": unreferenced,
    }
    return rows, stats, checks


def audit_mask_pairs(case: dict[str, Any], root: Path) -> tuple[list[dict[str, Any]], dict[str, Any], list[dict[str, Any]]]:
    checks: list[dict[str, Any]] = []
    images = {path.stem: path for path in image_files(root / "images")}
    masks = {path.stem: path for path in image_files(root / "masks")}
    shared = sorted(images.keys() & masks.keys())
    missing_masks = sorted(images.keys() - masks.keys())
    orphan_masks = sorted(masks.keys() - images.keys())
    add_check(checks, "images-present", bool(images), len(images))
    add_check(checks, "one-mask-per-image", not missing_masks, len(missing_masks))
    add_check(checks, "no-orphan-masks", not orphan_masks, len(orphan_masks))
    split_cfg = case["split"]
    splits = fixed_split(shared, split_cfg["ratios"], split_cfg["seed"])
    rows = [
        {
            "case_id": case["id"], "split": split, "image": portable(images[stem], root),
            "target": portable(masks[stem], root), "group": "", "annotation_count": 1,
            "class_name": case["classes"][0],
        }
        for split, stems in splits.items() for stem in stems
    ]
    bbox_file = root / "kavsir_bboxes.json"
    add_check(checks, "official-bbox-metadata-present", bbox_file.exists(), bbox_file.name, severity="warning")
    stats = {
        "samples": len(rows), "images": len(images), "masks": len(masks),
        "split_counts": {split: len(stems) for split, stems in splits.items()},
    }
    return rows, stats, checks


def audit_mot17(case: dict[str, Any], root: Path) -> tuple[list[dict[str, Any]], dict[str, Any], list[dict[str, Any]]]:
    checks: list[dict[str, Any]] = []
    rows: list[dict[str, Any]] = []
    split_counts: Counter[str] = Counter()
    annotation_counts: Counter[str] = Counter()
    missing_images = 0
    for split, annotation_name in (("train", "train_half.json"), ("val", "val_half.json")):
        annotation_path = root / "annotations" / annotation_name
        add_check(checks, f"{split}-annotations-present", annotation_path.exists(), annotation_name)
        if not annotation_path.exists():
            continue
        payload = load_json(annotation_path)
        by_image: Counter[int] = Counter(annotation["image_id"] for annotation in payload.get("annotations", []))
        annotation_counts[split] = sum(by_image.values())
        for image_meta in payload.get("images", []):
            relative_name = Path(image_meta["file_name"])
            # The COCO half manifests keep the original sequence names. The
            # local images/half directory only contains a derived second-half
            # copy, while images/train contains every frame used by both files.
            image = root / "images" / "train" / relative_name
            if not image.exists():
                missing_images += 1
            group = relative_name.parts[0] if relative_name.parts else ""
            rows.append({
                "case_id": case["id"], "split": split, "image": portable(image, root),
                "target": portable(annotation_path, root), "group": group,
                "annotation_count": by_image[image_meta["id"]], "class_name": "pedestrian",
            })
            split_counts[split] += 1
    test_images = image_files(root / "images" / "test")
    for image in test_images:
        relative = image.relative_to(root / "images" / "test")
        rows.append({
            "case_id": case["id"], "split": "test", "image": portable(image, root),
            "target": "", "group": relative.parts[0] if relative.parts else "",
            "annotation_count": 0, "class_name": "pedestrian",
        })
        split_counts["test"] += 1
    add_check(checks, "all-half-images-exist", missing_images == 0, missing_images)
    add_check(checks, "official-test-present", bool(test_images), len(test_images))
    add_check(
        checks, "test-ground-truth-available", False, "official test labels are private",
        severity="info", action="Use val_half for local acceptance and test only for final benchmark submission.",
    )
    stats = {
        "samples": len(rows), "split_counts": dict(split_counts),
        "annotation_counts": dict(annotation_counts),
        "validation_ground_truth": "val_half.json",
    }
    return rows, stats, checks


def audit_coco_seg(case: dict[str, Any], root: Path) -> tuple[list[dict[str, Any]], dict[str, Any], list[dict[str, Any]]]:
    checks: list[dict[str, Any]] = []
    annotation_path = root / "annotations" / "instances_default.json"
    add_check(checks, "coco-annotations-present", annotation_path.exists(), portable(annotation_path, root))
    if not annotation_path.exists():
        return [], {"samples": 0, "split_counts": {}}, checks
    payload = load_json(annotation_path)
    images = payload.get("images", [])
    annotations = payload.get("annotations", [])
    by_image: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for annotation in annotations:
        by_image[annotation["image_id"]].append(annotation)
    split_cfg = case["split"]
    splits = fixed_split(sorted(images, key=lambda item: item["id"]), split_cfg["ratios"], split_cfg["seed"])
    rows: list[dict[str, Any]] = []
    missing_images = invalid_segmentations = 0
    for split, records in splits.items():
        for image_meta in records:
            image = root / "images" / "default" / image_meta["file_name"]
            if not image.exists():
                missing_images += 1
            image_annotations = by_image.get(image_meta["id"], [])
            invalid_segmentations += sum(1 for item in image_annotations if not item.get("segmentation"))
            rows.append({
                "case_id": case["id"], "split": split, "image": portable(image, root),
                "target": portable(annotation_path, root), "group": "",
                "annotation_count": len(image_annotations), "class_name": "corrosion",
            })
    categories = [item.get("name") for item in payload.get("categories", [])]
    add_check(checks, "all-coco-images-exist", missing_images == 0, missing_images)
    add_check(checks, "all-annotations-have-segmentation", invalid_segmentations == 0, invalid_segmentations)
    add_check(checks, "single-corrosion-category", len(categories) == 1, categories)
    add_check(
        checks, "readme-count-matches-source", len(images) == 660,
        {"readme_claim": 660, "actual": len(images)}, severity="warning",
        action="Treat 110 source images as authoritative; do not report the aspirational augmentation count.",
    )
    stats = {
        "samples": len(rows), "images": len(images), "annotations": len(annotations),
        "categories_raw": categories,
        "split_counts": {split: len(records) for split, records in splits.items()},
    }
    return rows, stats, checks


def audit_imagefolder(case: dict[str, Any], root: Path) -> tuple[list[dict[str, Any]], dict[str, Any], list[dict[str, Any]]]:
    checks: list[dict[str, Any]] = []
    split_cfg = case["split"]
    class_counts: dict[str, int] = {}
    rows: list[dict[str, Any]] = []
    split_counts: Counter[str] = Counter()
    missing_classes: list[str] = []
    for class_name in case["classes"]:
        class_root = root / class_name
        files = image_files(class_root)
        class_counts[class_name] = len(files)
        if not files:
            missing_classes.append(class_name)
            continue
        splits = fixed_split(files, split_cfg["ratios"], split_cfg["seed"])
        for split, images in splits.items():
            for image in images:
                rows.append({
                    "case_id": case["id"], "split": split, "image": portable(image, root),
                    "target": class_name, "group": "", "annotation_count": 1,
                    "class_name": class_name,
                })
                split_counts[split] += 1
    add_check(checks, "all-configured-classes-present", not missing_classes, missing_classes)
    add_check(checks, "classification-images-present", bool(rows), len(rows))
    add_check(
        checks, "lot-level-groups-recorded", False, "no lot/wafer IDs in filenames or manifest",
        severity="warning", action="Replace the deterministic stratified split when source lot IDs become available.",
    )
    stats = {"samples": len(rows), "class_counts": class_counts, "split_counts": dict(split_counts)}
    return rows, stats, checks


def audit_yolo_directories(case: dict[str, Any], root: Path) -> tuple[list[dict[str, Any]], dict[str, Any], list[dict[str, Any]]]:
    checks: list[dict[str, Any]] = []
    rows: list[dict[str, Any]] = []
    split_counts: Counter[str] = Counter()
    class_counts: Counter[int] = Counter()
    missing_labels = orphan_labels = invalid_labels = 0
    for source_split, output_split in (("train", "train"), ("valid", "val"), ("test", "test")):
        image_root = root / source_split / "images"
        label_root = root / source_split / "labels"
        images = image_files(image_root)
        image_keys: set[str] = set()

        def inspect(image: Path) -> tuple[Path, Path, int, Counter[int], int]:
            relative = image.relative_to(image_root)
            label = label_root / relative.with_suffix(".txt")
            annotation_count, labels, invalid = parse_yolo_label(label, len(case["classes"]))
            return image, label, annotation_count, labels, invalid

        with ThreadPoolExecutor(max_workers=16) as pool:
            inspected = pool.map(inspect, images, chunksize=128)
            for image, label, annotation_count, labels, invalid in inspected:
                relative = image.relative_to(image_root)
                image_keys.add(relative.with_suffix("").as_posix().lower())
                if not label.exists():
                    missing_labels += 1
                class_counts.update(labels)
                invalid_labels += invalid
                rows.append({
                    "case_id": case["id"], "split": output_split, "image": portable(image, root),
                    "target": portable(label, root), "group": "", "annotation_count": annotation_count,
                    "class_name": "",
                })
                split_counts[output_split] += 1
        label_keys = {
            path.relative_to(label_root).with_suffix("").as_posix().lower()
            for path in label_root.rglob("*.txt") if path.is_file()
        } if label_root.exists() else set()
        orphan_labels += len(label_keys - image_keys)
        add_check(checks, f"{source_split}-images-present", bool(images), len(images))
    add_check(checks, "one-label-file-per-image", missing_labels == 0, missing_labels)
    add_check(checks, "no-orphan-label-files", orphan_labels == 0, orphan_labels)
    add_check(checks, "valid-yolo-labels", invalid_labels == 0, invalid_labels)
    data_yaml = root / "data.yaml"
    yaml_text = data_yaml.read_text(encoding="utf-8", errors="replace") if data_yaml.exists() else ""
    add_check(
        checks, "data-yaml-root-portable", "path: /Drone_dataset" not in yaml_text,
        "data.yaml uses /Drone_dataset", severity="warning",
        action="Generated TaskSpec local_path is authoritative; do not invoke training with the stale YAML root.",
    )
    weights = sorted(path.name for path in root.glob("drone_*.pt"))
    add_check(
        checks, "legacy-weights-have-reproducibility-record", False,
        {"weights": weights, "logs_found": False}, severity="warning",
        action="Train a new versioned baseline; retain legacy weights only as comparison candidates.",
    )
    stats = {
        "samples": len(rows), "split_counts": dict(split_counts),
        "annotation_counts": {case["classes"][key]: value for key, value in sorted(class_counts.items())},
        "legacy_weights": weights,
    }
    return rows, stats, checks


ADAPTERS = {
    "yolo-split-files": audit_yolo_split_files,
    "mask-pairs": audit_mask_pairs,
    "mot17-coco-half": audit_mot17,
    "coco-seg": audit_coco_seg,
    "imagefolder-stratified": audit_imagefolder,
    "yolo-directories": audit_yolo_directories,
}


def write_manifest(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=MANIFEST_COLUMNS)
        writer.writeheader()
        writer.writerows(sorted(rows, key=lambda row: (row["split"], row["image"])))


def build_task_spec(case: dict[str, Any], root: Path, version: str) -> dict[str, Any]:
    task_spec = copy.deepcopy(case["task_spec"])
    task_spec["dataset"]["version_id"] = f"manifest-sha256:{version}"
    task_spec["dataset"]["local_path"] = str(root.resolve())
    return task_spec


def validate_task_spec(task_spec: dict[str, Any]) -> tuple[bool, str]:
    backend_root = REPO_ROOT / "backend"
    sys.path.insert(0, str(backend_root))
    try:
        from app.schemas.task_spec import TaskSpec

        TaskSpec.model_validate(task_spec)
        return True, "validated by backend TaskSpec"
    except Exception as exc:  # dependency availability and schema errors are both reported
        return False, f"{type(exc).__name__}: {exc}"
    finally:
        try:
            sys.path.remove(str(backend_root))
        except ValueError:
            pass


def dataset_card(case: dict[str, Any], root: Path, stats: dict[str, Any], version: str, checks: list[dict[str, Any]]) -> str:
    failed = [item for item in checks if not item["ok"]]
    source = case["source"]
    lines = [
        f"# {case['title']} 数据卡",
        "",
        f"- 案例 ID：`{case['id']}`",
        f"- 本地只读源：`{root}`",
        f"- 数据版本：`manifest-sha256:{version}`",
        f"- 样本数：{stats.get('samples', 0)}",
        f"- 固定划分：`{json.dumps(stats.get('split_counts', {}), ensure_ascii=False)}`",
        f"- 来源：{source.get('name')}",
        f"- 来源链接：{source.get('url') or '待补'}",
        f"- 许可：{source.get('license')}（状态：`{source.get('license_status')}`）",
        f"- 使用范围：`{source.get('usage_scope')}`",
        "",
        "## 复现规则",
        "",
        "划分由本仓库配置和固定 seed 生成。完整样本路径写入 `manifest.csv`，训练必须记录本数据版本；不得修改 E 盘源文件来迎合配置。",
        "",
        "## 当前异常与限制",
        "",
    ]
    if failed:
        for item in failed:
            lines.append(f"- `{item['severity']}` `{item['code']}`：{item['evidence']}")
    else:
        lines.append("- 自动数据结构检查全部通过。")
    lines.extend(["", "## 外部确认项", ""])
    lines.extend(f"- {item}" for item in case.get("external_gates", []))
    return "\n".join(lines)


def prepare_case(case: dict[str, Any], root: Path, output_root: Path) -> dict[str, Any]:
    checks: list[dict[str, Any]] = []
    add_check(checks, "source-root-exists", root.exists(), str(root))
    rows: list[dict[str, Any]] = []
    stats: dict[str, Any] = {"samples": 0, "split_counts": {}}
    if root.exists():
        rows, stats, adapter_checks = ADAPTERS[case["adapter"]](case, root)
        checks.extend(adapter_checks)
    version = manifest_fingerprint(rows)
    task_spec = build_task_spec(case, root, version)
    task_valid, task_evidence = validate_task_spec(task_spec)
    add_check(checks, "task-spec-valid", task_valid, task_evidence)
    add_check(checks, "non-empty-fixed-manifest", bool(rows), len(rows))
    blockers = [item for item in checks if item["severity"] == "error" and not item["ok"]]
    case_output = output_root / case["id"]
    write_manifest(case_output / "manifest.csv", rows)
    summary = {
        "case_id": case["id"], "title": case["title"], "source_root": str(root.resolve()),
        "source": case["source"], "manifest_sha256": version, "stats": stats, "checks": checks,
        "implementation_start_ready": not blockers,
        "production_or_public_demo_ready": not blockers and not case.get("external_gates"),
        "automated_blockers": blockers,
        "external_gates": case.get("external_gates", []),
        "implementation_backlog": case.get("capability_gaps", []),
    }
    write_json(case_output / "dataset-summary.json", summary)
    write_json(case_output / "task-spec.json", task_spec)
    write_json(case_output / "deployment-contract.json", {
        "case_id": case["id"], "manifest_sha256": version,
        "deployment": case["deployment"], "acceptance": case["acceptance"],
        "implementation_backlog": case.get("capability_gaps", []),
        "external_gates": case.get("external_gates", []),
    })
    write_text(case_output / "dataset-card.md", dataset_card(case, root, stats, version, checks))
    return summary


def report_markdown(results: list[dict[str, Any]], output_root: Path) -> str:
    ready_count = sum(bool(item["implementation_start_ready"]) for item in results)
    lines = [
        "# 六案例实施前置材料审计",
        "",
        f"技术材料就绪：**{ready_count}/6**。这里的“就绪”表示数据可读、固定清单已生成、TaskSpec 通过后端校验且没有自动化阻断项；不表示已经完成训练或真实部署。",
        "",
        "| 案例 | 样本/帧 | 固定划分 | 可开始实现 | 公开/生产可用 |",
        "|---|---:|---|---|---|",
    ]
    for item in results:
        stats = item["stats"]
        lines.append(
            f"| {item['title']} | {stats.get('samples', 0)} | "
            f"`{json.dumps(stats.get('split_counts', {}), ensure_ascii=False)}` | "
            f"{'是' if item['implementation_start_ready'] else '否'} | "
            f"{'是' if item['production_or_public_demo_ready'] else '否'} |"
        )
    lines.extend(["", "## 自动化阻断项", ""])
    blockers_found = False
    for item in results:
        for blocker in item["automated_blockers"]:
            blockers_found = True
            lines.append(f"- {item['case_id']} / `{blocker['code']}`：{blocker['evidence']}")
    if not blockers_found:
        lines.append("- 无。")
    lines.extend(["", "## 实现任务与外部确认", ""])
    for item in results:
        lines.append(f"### {item['title']}")
        lines.append("")
        lines.append("实现任务：")
        lines.extend(f"- {task}" for task in item["implementation_backlog"])
        lines.append("")
        lines.append("外部确认：")
        lines.extend(f"- {gate}" for gate in item["external_gates"])
        lines.append("")
    lines.extend([
        "## 生成物",
        "",
        f"完整 `manifest.csv`、数据卡、TaskSpec、部署契约和 JSON 审计证据位于 `{output_root}`。这些文件由脚本重建，不提交大清单。",
    ])
    return "\n".join(lines)


def parse_overrides(values: list[str]) -> dict[str, Path]:
    overrides: dict[str, Path] = {}
    for value in values:
        if "=" not in value:
            raise ValueError(f"--root must use case-id=path: {value}")
        case_id, path = value.split("=", 1)
        overrides[case_id.strip()] = Path(path.strip())
    return overrides


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--case", action="append", default=[], help="Only prepare this case ID; repeatable.")
    parser.add_argument("--root", action="append", default=[], help="Override root as case-id=path; repeatable.")
    parser.add_argument("--report", type=Path, help="Optional compact Markdown snapshot path.")
    parser.add_argument(
        "--aggregate-existing", action="store_true",
        help="Rebuild the global report from existing per-case summaries without rescanning source data.",
    )
    args = parser.parse_args()
    config = load_json(args.config)
    overrides = parse_overrides(args.root)
    selected = [case for case in config["cases"] if not args.case or case["id"] in args.case]
    if not selected:
        parser.error("No configured case matched --case")
    if args.aggregate_existing:
        results = []
        for case in selected:
            summary_path = args.output / case["id"] / "dataset-summary.json"
            if not summary_path.exists():
                parser.error(f"Missing existing summary: {summary_path}")
            results.append(load_json(summary_path))
    else:
        results = [prepare_case(case, resolve_root(case, overrides), args.output) for case in selected]
    write_json(args.output / "readiness-report.json", {
        "schema_version": config["schema_version"], "case_count": len(results), "results": results,
    })
    report = report_markdown(results, args.output)
    write_text(args.output / "README.md", report)
    if args.report:
        write_text(args.report, report)
    ready_count = sum(bool(item["implementation_start_ready"]) for item in results)
    print(f"Prepared {len(results)} cases; implementation-start ready: {ready_count}/{len(results)}")
    print(f"Report: {args.output / 'README.md'}")
    return 0 if ready_count == len(results) else 2


if __name__ == "__main__":
    raise SystemExit(main())
