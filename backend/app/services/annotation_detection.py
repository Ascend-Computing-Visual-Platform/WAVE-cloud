"""检测数据集图片是否已有外部标注文件。

全面扫描数据集目录中的所有文件，按文件名匹配标注文件到图片。

支持的标注格式:
- TXT: YOLO Darknet, YOLOv3-v12, Scaled-YOLOv4, YOLOv5 OBB, YOLOv6, YOLOv8 OBB
- XML: Pascal VOC
- JSON: COCO, COCO-MMDetection, CreateML, PaliGemma, Florence 2, OpenAI
- JSONL: PaliGemma, Florence 2, OpenAI
- CSV: Tensorflow Object Detection, RetinaNet, Multi-Label Classification
"""

from __future__ import annotations

import json
import logging
from pathlib import Path

from app.storage_local import local_path_for_key

logger = logging.getLogger(__name__)

# ============================================================
# 文件扩展名分类
# ============================================================

IMAGE_EXTENSIONS = frozenset(
    {
        ".jpg",
        ".jpeg",
        ".png",
        ".bmp",
        ".webp",
        ".avif",
        ".gif",
        ".tiff",
        ".tif",
    }
)

# 标注文件扩展名 -> 格式标识
ANNOTATION_EXTENSION_MAP: dict[str, str] = {
    ".txt": "yolo",  # YOLO Darknet (所有 v3-v12 变体)
    ".xml": "voc",  # Pascal VOC
    ".json": "coco",  # COCO / CreateML / COCO-MMDetection
    ".jsonl": "jsonl",  # PaliGemma / Florence 2 / OpenAI
    ".csv": "csv",  # Tensorflow / RetinaNet / Multi-Label
}

# COCO JSON 文件的特征文件名（单文件包含所有标注）
COCO_SINGLE_FILE_NAMES = frozenset(
    {
        "annotations.json",
        "_annotations.coco.json",
        "instances.json",
        "instances_train.json",
        "instances_val.json",
        "instances_test.json",
        "result.json",
        "coco_annotations.json",
    }
)

# 数据集目录中应排除的子目录（非标注相关）
EXCLUDE_DIRS = frozenset(
    {
        "__pycache__",
        ".git",
        ".svn",
        "node_modules",
        ".cache",
        ".tmp",
        "temp",
        "tmp",
    }
)


# ============================================================
# 文件名匹配工具
# ============================================================


def _normalize_stem(filename: str) -> str:
    """将文件名转为小写 stem（不含扩展名），用于匹配。

    处理特殊情况:
    - 去除 Roboflow 风格的前缀（如 "rf_" + hash）
    - 去除 UUID 前缀（如 "a1b2c3d4e5f6_"）
    - 统一小写
    """
    stem = Path(filename).stem.lower()

    # 去除 Roboflow 前缀: rf_{hash}_
    if stem.startswith("rf_") and len(stem) > 3:
        parts = stem[3:].split("_", 1)
        if len(parts) == 2 and len(parts[0]) >= 6:
            stem = parts[1]

    # 去除 UUID 前缀: {12hex}_
    if (
        len(stem) > 13
        and stem[12] == "_"
        and all(c in "0123456789abcdef" for c in stem[:12])
    ):
        stem = stem[13:]

    return stem


def _is_annotation_file(path: Path) -> bool:
    """判断文件是否是标注文件。"""
    ext = path.suffix.lower()
    if ext not in ANNOTATION_EXTENSION_MAP:
        return False

    # 排除非标注的 JSON/CSV 文件
    name_lower = path.name.lower()
    skip_patterns = {
        ".json": {
            "package.json",
            "package-lock.json",
            "tsconfig.json",
            ".eslintrc.json",
        },
        ".csv": {"requirements.csv"},
        ".txt": {"readme.txt", "license.txt", "changelog.txt"},
    }
    for pattern in skip_patterns.get(ext, []):
        if name_lower == pattern:
            return False

    return True


def _is_image_file(path: Path) -> bool:
    """判断文件是否是图片文件。"""
    return path.suffix.lower() in IMAGE_EXTENSIONS


# ============================================================
# 目录扫描
# ============================================================


def scan_dataset_directory(dataset_dir: Path) -> dict[str, list[str]]:
    """递归扫描数据集目录，返回 stem -> 标注文件路径列表 的映射。

    不区分大小写匹配，支持同一张图片有多种格式的标注文件。

    Returns:
        dict: stem -> [annotation_file_paths]
    """
    annotation_map: dict[str, list[str]] = {}

    if not dataset_dir.is_dir():
        return annotation_map

    for path in dataset_dir.rglob("*"):
        # 跳过排除的目录
        if path.is_dir() and path.name.lower() in EXCLUDE_DIRS:
            continue
        if not path.is_file():
            continue
        if not _is_annotation_file(path):
            continue

        stem = _normalize_stem(path.name)
        if stem not in annotation_map:
            annotation_map[stem] = []
        annotation_map[stem].append(str(path))

    return annotation_map


def scan_coco_json(dataset_dir: Path) -> dict[str, dict] | None:
    """扫描 COCO 格式的 JSON 文件，构建 filename -> annotation_info 索引。

    COCO JSON 是单文件格式，包含所有图片的标注信息。
    """
    for name in COCO_SINGLE_FILE_NAMES:
        coco_path = dataset_dir / name
        if not coco_path.exists():
            continue
        try:
            with open(coco_path, encoding="utf-8") as f:
                data = json.load(f)
            if not isinstance(data, dict) or "images" not in data:
                continue

            index: dict[str, dict] = {}
            for img_info in data.get("images", []):
                fname = img_info.get("file_name", "")
                if fname:
                    # 用 normalized stem 作为 key
                    stem = _normalize_stem(fname)
                    index[stem] = img_info
            if index:
                return index
        except (json.JSONDecodeError, OSError):
            logger.debug("failed to parse COCO file: %s", coco_path, exc_info=True)
            continue

    return None


def scan_jsonl_files(dataset_dir: Path) -> dict[str, list[dict]]:
    """扫描 JSONL 文件，构建 stem -> 标注行列表 的映射。

    PaliGemma / Florence 2 / OpenAI 格式使用 JSONL（每行一个 JSON 对象）。
    """
    jsonl_map: dict[str, list[dict]] = {}

    if not dataset_dir.is_dir():
        return jsonl_map

    for path in dataset_dir.rglob("*.jsonl"):
        if path.is_dir():
            continue
        try:
            with open(path, encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        entry = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    # 尝试从 entry 中提取图片引用
                    img_ref = (
                        entry.get("image")
                        or entry.get("file_name")
                        or entry.get("image_id")
                        or entry.get("file")
                        or ""
                    )
                    if img_ref:
                        stem = _normalize_stem(img_ref)
                        if stem not in jsonl_map:
                            jsonl_map[stem] = []
                        jsonl_map[stem].append(entry)
        except OSError:
            logger.debug("failed to read JSONL file: %s", path, exc_info=True)
            continue

    return jsonl_map


def scan_csv_files(dataset_dir: Path) -> dict[str, list[dict]]:
    """扫描 CSV 文件，构建 stem -> 标注行列表 的映射。

    Tensorflow Object Detection / RetinaNet / Multi-Label Classification 使用 CSV。
    """
    import csv

    csv_map: dict[str, list[dict]] = {}

    if not dataset_dir.is_dir():
        return csv_map

    for path in dataset_dir.rglob("*.csv"):
        if path.is_dir():
            continue
        try:
            with open(path, encoding="utf-8", newline="") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    # 尝试常见的图片引用字段名
                    img_ref = (
                        row.get("filename")
                        or row.get("image")
                        or row.get("file_name")
                        or row.get("image_path")
                        or row.get("file")
                        or ""
                    )
                    if img_ref:
                        stem = _normalize_stem(img_ref)
                        if stem not in csv_map:
                            csv_map[stem] = []
                        csv_map[stem].append(dict(row))
        except (OSError, csv.Error):
            logger.debug("failed to read CSV file: %s", path, exc_info=True)
            continue

    return csv_map


# ============================================================
# 单图检测
# ============================================================


def detect_annotation_for_image(
    storage_key: str,
    annotation_map: dict[str, list[str]] | None = None,
    coco_index: dict[str, dict] | None = None,
    jsonl_map: dict[str, list[dict]] | None = None,
    csv_map: dict[str, list[dict]] | None = None,
) -> tuple[bool, str]:
    """检测单张图片是否有外部标注文件。

    Returns:
        (has_annotation, format) 元组，format 为检测到的标注格式标识
    """
    try:
        image_path = local_path_for_key(storage_key)
    except ValueError:
        return False, "none"

    if not image_path.exists():
        return False, "none"

    stem = _normalize_stem(image_path.name)

    # 1. 检查 TXT/XML/JSON 标注文件
    if annotation_map and stem in annotation_map:
        for ann_path_str in annotation_map[stem]:
            ann_path = Path(ann_path_str)
            ext = ann_path.suffix.lower()
            fmt = ANNOTATION_EXTENSION_MAP.get(ext, "unknown")
            # 验证文件确实存在且非空
            if ann_path.exists() and ann_path.stat().st_size > 0:
                return True, fmt

    # 2. 检查 COCO JSON 索引
    if coco_index and stem in coco_index:
        return True, "coco"

    # 3. 检查 JSONL 标注
    if jsonl_map and stem in jsonl_map:
        return True, "jsonl"

    # 4. 检查 CSV 标注
    if csv_map and stem in csv_map:
        return True, "csv"

    return False, "none"


# ============================================================
# 批量检测
# ============================================================


def detect_annotations_batch(
    storage_keys: list[str],
    dataset_id: str | None = None,
) -> dict[str, tuple[bool, str]]:
    """批量检测多张图片的标注状态。

    一次性扫描数据集目录，然后对每张图片进行匹配。

    Args:
        storage_keys: 图片存储键列表
        dataset_id: 数据集 ID，用于定位数据集目录

    Returns:
        storage_key -> (has_annotation, format) 映射
    """
    result: dict[str, tuple[bool, str]] = {key: (False, "none") for key in storage_keys}

    if not dataset_id:
        return result

    try:
        dataset_dir = local_path_for_key(f"datasets/{dataset_id}")
    except ValueError:
        return result

    if not dataset_dir.is_dir():
        return result

    # 一次性扫描所有标注文件
    annotation_map = scan_dataset_directory(dataset_dir)
    coco_index = scan_coco_json(dataset_dir)
    jsonl_map = scan_jsonl_files(dataset_dir)
    csv_map = scan_csv_files(dataset_dir)

    # 对每张图片进行匹配
    for key in storage_keys:
        result[key] = detect_annotation_for_image(
            key, annotation_map, coco_index, jsonl_map, csv_map
        )

    return result
