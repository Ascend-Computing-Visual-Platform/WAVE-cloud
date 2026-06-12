"""数据增强校验与训练管线生成。"""

from __future__ import annotations

from typing import Any

from app.services.augmentation_registry import AugmentationMethodRegistry

validate_augmentation_steps = AugmentationMethodRegistry.validate_steps


def build_augmentation_training_pipeline(steps: list[dict[str, Any]]) -> str:
    """根据增强步骤列表生成训练脚本片段。"""
    return AugmentationMethodRegistry.build_training_pipeline(steps)
