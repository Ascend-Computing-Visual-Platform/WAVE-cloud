from __future__ import annotations

from app.services.preprocessing import (
    split_dataset,
    split_dataset_by_frame_count,
    validate_preprocessing_steps,
)


def test_validate_preprocessing_steps_accepts_resize() -> None:
    errors = validate_preprocessing_steps(
        [{"type": "resize", "width": 512, "height": 512, "strategy": "stretch"}]
    )
    assert errors == []


def test_validate_preprocessing_steps_rejects_unknown_type() -> None:
    errors = validate_preprocessing_steps([{"type": "unknown-op"}])
    assert len(errors) == 1
    assert "unknown-op" in errors[0]


def test_validate_preprocessing_steps_rejects_invalid_resize_size() -> None:
    errors = validate_preprocessing_steps(
        [{"type": "resize", "width": 8, "height": 512}]
    )
    assert any("尺寸" in e for e in errors)


def test_split_dataset_respects_ratios_with_seed() -> None:
    ids = [f"img-{i}" for i in range(10)]
    split = split_dataset(ids, train_ratio=0.8, valid_ratio=0.1, shuffle=True, seed=42)
    assert len(split["train"]) == 8
    assert len(split["valid"]) == 1
    assert len(split["test"]) == 1
    assert sorted(split["train"] + split["valid"] + split["test"]) == sorted(ids)


def test_split_dataset_by_frame_count() -> None:
    ids = [f"img-{i}" for i in range(5)]
    split = split_dataset_by_frame_count(
        ids,
        train_frames=2,
        valid_frames=1,
        test_frames=1,
        shuffle=False,
    )
    assert len(split["train"]) == 2
    assert len(split["valid"]) == 1
    assert len(split["test"]) == 2
