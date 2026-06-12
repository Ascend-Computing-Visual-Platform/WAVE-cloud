from __future__ import annotations

from app.services.augmentation import build_augmentation_training_pipeline


def test_build_augmentation_training_pipeline_includes_flip() -> None:
    code = build_augmentation_training_pipeline(
        [{"type": "flip", "direction": "horizontal"}]
    )
    assert "flip" in code.lower() or "horizontal" in code.lower()


def test_build_augmentation_training_pipeline_empty_steps() -> None:
    code = build_augmentation_training_pipeline([])
    assert isinstance(code, str)
