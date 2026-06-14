from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

from app.schemas.pipeline_spec import YoloDatasetCheck, YoloSplitCheck

_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
_MAX_DATA_YAML_BYTES = 128 * 1024


def validate_yolo_dataset(root_path: str) -> YoloDatasetCheck:
    root = Path(root_path).expanduser()
    errors: list[str] = []
    warnings: list[str] = []
    splits: list[YoloSplitCheck] = []

    if not root.exists():
        return YoloDatasetCheck(
            valid=False,
            root=str(root),
            data_yaml_found=False,
            errors=["目录不存在"],
        )
    if not root.is_dir():
        return YoloDatasetCheck(
            valid=False,
            root=str(root),
            data_yaml_found=False,
            errors=["路径不是目录"],
        )

    data_yaml = _find_data_yaml(root)
    data_yaml_found = data_yaml is not None
    yaml_doc: dict[str, Any] = {}
    if data_yaml is None:
        errors.append("缺少 data.yaml 或 data.yml")
    else:
        try:
            if data_yaml.stat().st_size > _MAX_DATA_YAML_BYTES:
                errors.append("data.yaml 过大，拒绝读取")
            else:
                parsed = yaml.safe_load(data_yaml.read_text(encoding="utf-8"))
                if isinstance(parsed, dict):
                    yaml_doc = parsed
                else:
                    errors.append("data.yaml 不是合法 YAML 对象")
        except UnicodeDecodeError:
            errors.append("data.yaml 不是 UTF-8 文本")
        except yaml.YAMLError as exc:
            errors.append(f"data.yaml 解析失败: {exc}")
        except OSError as exc:
            errors.append(f"data.yaml 读取失败: {exc}")

    names = yaml_doc.get("names")
    if data_yaml_found and not names:
        warnings.append("data.yaml 未声明 names 类别列表")

    for split in ("train", "val", "test"):
        candidate = _candidate_from_yaml(root, yaml_doc.get(split))
        checked = _check_split(root, split, candidate)
        if checked.image_count or checked.label_count or split in {"train", "val"}:
            splits.append(checked)

    split_by_name = {s.name: s for s in splits}
    for required in ("train", "val"):
        item = split_by_name.get(required)
        if item is None or item.image_count == 0:
            errors.append(f"缺少 {required} 图片目录或图片")
        if item is None or item.label_count == 0:
            warnings.append(f"{required} 标签为空或未找到")
        elif item.missing_label_count:
            warnings.append(
                f"{required} 有 {item.missing_label_count} 张图片缺少同名 .txt 标签"
            )

    return YoloDatasetCheck(
        valid=not errors,
        root=str(root),
        data_yaml_found=data_yaml_found,
        data_yaml_path=str(data_yaml) if data_yaml else None,
        splits=splits,
        errors=errors,
        warnings=warnings,
    )


def _find_data_yaml(root: Path) -> Path | None:
    for name in ("data.yaml", "data.yml"):
        candidate = root / name
        if candidate.is_file():
            return candidate
    return None


def _candidate_from_yaml(root: Path, value: object) -> tuple[Path, Path] | None:
    if not isinstance(value, str) or not value.strip():
        return None
    image_dir = Path(value.strip())
    if not image_dir.is_absolute():
        image_dir = root / image_dir
    label_dir = _infer_label_dir(image_dir)
    return image_dir, label_dir


def _check_split(
    root: Path,
    split: str,
    yaml_candidate: tuple[Path, Path] | None,
) -> YoloSplitCheck:
    candidates: list[tuple[Path, Path]] = []
    if yaml_candidate is not None:
        candidates.append(yaml_candidate)
    candidates.extend(
        [
            (root / split / "images", root / split / "labels"),
            (root / "images" / split, root / "labels" / split),
        ]
    )

    for image_dir, label_dir in candidates:
        if image_dir.is_dir():
            images = _list_images(image_dir)
            labels = _list_labels(label_dir)
            missing = _missing_labels(images, labels)
            return YoloSplitCheck(
                name=split,
                image_dir=str(image_dir),
                label_dir=str(label_dir) if label_dir.is_dir() else None,
                image_count=len(images),
                label_count=len(labels),
                missing_label_count=missing,
            )

    return YoloSplitCheck(name=split)


def _infer_label_dir(image_dir: Path) -> Path:
    parts = list(image_dir.parts)
    if "images" in parts:
        idx = len(parts) - 1 - list(reversed(parts)).index("images")
        parts[idx] = "labels"
        return Path(*parts)
    return image_dir.parent / "labels"


def _list_images(image_dir: Path) -> list[Path]:
    if not image_dir.is_dir():
        return []
    return sorted(
        p
        for p in image_dir.iterdir()
        if p.is_file() and p.suffix.lower() in _IMAGE_EXTS
    )


def _list_labels(label_dir: Path) -> list[Path]:
    if not label_dir.is_dir():
        return []
    return sorted(
        p for p in label_dir.iterdir() if p.is_file() and p.suffix.lower() == ".txt"
    )


def _missing_labels(images: list[Path], labels: list[Path]) -> int:
    label_stems = {p.stem for p in labels}
    return sum(1 for img in images if img.stem not in label_stems)
