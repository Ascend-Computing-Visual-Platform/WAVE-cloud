from __future__ import annotations

from app.services.augmentation import validate_augmentation_steps


def test_validate_augmentation_steps_accepts_flip() -> None:
    errors = validate_augmentation_steps(
        [{"type": "flip", "direction": "horizontal"}]
    )
    assert errors == []


def test_validate_augmentation_steps_rejects_unknown_type() -> None:
    errors = validate_augmentation_steps([{"type": "unknown-aug"}])
    assert len(errors) == 1
    assert "unknown-aug" in errors[0]


def test_validate_augmentation_steps_rejects_invalid_direction() -> None:
    errors = validate_augmentation_steps(
        [{"type": "flip", "direction": "diagonal"}]
    )
    assert len(errors) >= 1
