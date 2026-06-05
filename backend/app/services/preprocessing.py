"""图像预处理服务 — 在版本创建/训练数据导出时应用预处理步骤。

支持的预处理类型:
  - auto-orient: 根据 EXIF 信息自动修正方向
  - resize: 缩放图片 (stretch / fit / fill)
  - grayscale: 灰度化
  - contrast: 自动对比度调整 (CLAHE / 直方图均衡化)
  - random-sample: 随机采样
"""

from __future__ import annotations

import io
import logging
import random
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

# Pillow 在运行时按需导入, 允许在未安装时优雅降级
try:
    from PIL import Image, ImageOps, ImageFilter
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

# ---------------------------------------------------------------------------
# 预处理步骤验证
# ---------------------------------------------------------------------------

VALID_STEP_TYPES = {
    "auto-orient",
    "resize",
    "grayscale",
    "contrast",
    "random-sample",
    "tile",
    "isolate",
    "static-crop",
    "dynamic-crop",
    "remap",
    "filter-null",
    "filter-tags",
}

VALID_RESIZE_STRATEGIES = {"stretch", "fit", "fill"}
VALID_CONTRAST_METHODS = {"clahe", "histeq"}


def validate_preprocessing_steps(steps: list[dict[str, Any]]) -> list[str]:
    """校验预处理步骤列表，返回错误信息列表（空 = 合法）。"""
    errors: list[str] = []
    for i, step in enumerate(steps):
        step_type = step.get("type")
        if not step_type:
            errors.append(f"步骤 {i}: 缺少 type 字段")
            continue
        if step_type not in VALID_STEP_TYPES:
            errors.append(f"步骤 {i}: 未知的预处理类型 '{step_type}'")
            continue
        if step_type == "resize":
            w = step.get("width", 512)
            h = step.get("height", 512)
            strategy = step.get("strategy", "stretch")
            if not (32 <= w <= 4096) or not (32 <= h <= 4096):
                errors.append(f"步骤 {i}: resize 尺寸超出范围 [32, 4096]")
            if strategy not in VALID_RESIZE_STRATEGIES:
                errors.append(f"步骤 {i}: 未知的缩放策略 '{strategy}'")
        if step_type == "contrast":
            method = step.get("method", "clahe")
            if method not in VALID_CONTRAST_METHODS:
                errors.append(f"步骤 {i}: 未知的对比度方法 '{method}'")
        if step_type == "random-sample":
            ratio = step.get("ratio", 0.5)
            if not (0.01 <= ratio <= 1.0):
                errors.append(f"步骤 {i}: random-sample 比例超出范围 [0.01, 1.0]")
    return errors


# ---------------------------------------------------------------------------
# 预处理执行
# ---------------------------------------------------------------------------

def apply_preprocessing_to_image(
    img_bytes: bytes,
    steps: list[dict[str, Any]],
) -> bytes:
    """对单张图片应用预处理步骤链，返回处理后的字节流。

    如果 Pillow 未安装，原样返回。
    """
    if not HAS_PIL or not steps:
        return img_bytes

    try:
        img = Image.open(io.BytesIO(img_bytes))
    except Exception:
        logger.warning("无法打开图片，跳过预处理")
        return img_bytes

    for step in steps:
        step_type = step.get("type")
        try:
            if step_type == "auto-orient":
                img = ImageOps.exif_transpose(img) or img
            elif step_type == "resize":
                img = _apply_resize(img, step)
            elif step_type == "grayscale":
                img = img.convert("L").convert("RGB")
            elif step_type == "contrast":
                img = _apply_contrast(img, step)
            # 其他类型 (tile, isolate 等) 为高级功能, 暂不实现
        except Exception:
            logger.warning("预处理步骤 %s 失败，跳过", step_type, exc_info=True)

    buf = io.BytesIO()
    fmt = img.format or "PNG"
    save_fmt = "PNG" if fmt.upper() not in ("JPEG", "JPG", "PNG", "WEBP") else fmt.upper()
    if save_fmt == "JPEG" and img.mode == "RGBA":
        img = img.convert("RGB")
    img.save(buf, format=save_fmt)
    return buf.getvalue()


def _apply_resize(img: Image.Image, step: dict[str, Any]) -> Image.Image:
    w = int(step.get("width", 512))
    h = int(step.get("height", 512))
    strategy = step.get("strategy", "stretch")
    if strategy == "stretch":
        return img.resize((w, h), Image.LANCZOS)
    elif strategy == "fit":
        img.thumbnail((w, h), Image.LANCZOS)
        return img
    elif strategy == "fill":
        return ImageOps.fit(img, (w, h), method=Image.LANCZOS)
    return img.resize((w, h), Image.LANCZOS)


def _apply_contrast(img: Image.Image, step: dict[str, Any]) -> Image.Image:
    method = step.get("method", "clahe")
    if method == "histeq":
        return ImageOps.equalize(img)
    # CLAHE 近似: 使用 autocontrast
    clip_limit = float(step.get("clip_limit", 2.0))
    # Pillow 没有原生 CLAHE, 使用 autocontrast 作为近似
    return ImageOps.autocontrast(img, cutoff=100 / clip_limit)


# ---------------------------------------------------------------------------
# 随机采样
# ---------------------------------------------------------------------------

def apply_random_sample(
    image_ids: list[str],
    ratio: float = 0.5,
) -> list[str]:
    """从图片 ID 列表中随机采样指定比例。"""
    if ratio >= 1.0:
        return image_ids
    n = max(1, int(len(image_ids) * ratio))
    return random.sample(image_ids, min(n, len(image_ids)))


# ---------------------------------------------------------------------------
# 数据集拆分
# ---------------------------------------------------------------------------

def split_dataset(
    image_ids: list[str],
    train_ratio: float = 0.8,
    valid_ratio: float = 0.1,
    *,
    shuffle: bool = True,
    seed: int | None = None,
) -> dict[str, list[str]]:
    """将图片 ID 列表按比例随机拆分为 train/valid/test。

    Args:
        image_ids: 图片 ID 列表
        train_ratio: 训练集比例
        valid_ratio: 验证集比例
        shuffle: 是否随机打乱 (默认 True)
        seed: 随机种子 (可复现)

    Returns:
        {"train": [...], "valid": [...], "test": [...]}
    """
    ids = list(image_ids)
    if shuffle:
        rng = random.Random(seed)
        rng.shuffle(ids)

    total = len(ids)
    train_n = int(total * train_ratio)
    valid_n = int(total * valid_ratio)
    test_n = total - train_n - valid_n

    return {
        "train": ids[:train_n],
        "valid": ids[train_n : train_n + valid_n],
        "test": ids[train_n + valid_n :],
    }


def split_dataset_by_frame_count(
    image_ids: list[str],
    train_frames: int,
    valid_frames: int,
    test_frames: int,
    *,
    shuffle: bool = True,
    seed: int | None = None,
) -> dict[str, list[str]]:
    """按帧数（绝对数量）拆分数据集。

    优先按指定帧数分配，剩余图片归入 test。
    如果指定帧数总和超过总量，按比例缩放。

    Args:
        image_ids: 图片 ID 列表
        train_frames: 训练集帧数
        valid_frames: 验证集帧数
        test_frames: 测试集帧数
        shuffle: 是否随机打乱
        seed: 随机种子

    Returns:
        {"train": [...], "valid": [...], "test": [...]}
    """
    ids = list(image_ids)
    total = len(ids)

    if shuffle:
        rng = random.Random(seed)
        rng.shuffle(ids)

    requested_total = train_frames + valid_frames + test_frames

    # 如果请求帧数总和超过实际总量，按比例缩放
    if requested_total > total and requested_total > 0:
        scale = total / requested_total
        train_n = int(train_frames * scale)
        valid_n = int(valid_frames * scale)
    else:
        train_n = min(train_frames, total)
        valid_n = min(valid_frames, total - train_n)

    test_n = total - train_n - valid_n

    return {
        "train": ids[:train_n],
        "valid": ids[train_n : train_n + valid_n],
        "test": ids[train_n + valid_n :],
    }
