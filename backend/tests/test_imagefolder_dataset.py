from __future__ import annotations

from pathlib import Path
import zipfile

from app.services.imagefolder_dataset import (
    normalize_class_name,
    prepare_imagefolder_archive,
    validate_imagefolder_dataset,
)


def _write_image(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"test-image")


def test_validate_imagefolder_with_explicit_splits(tmp_path: Path) -> None:
    for split in ("train", "val"):
        for class_name in ("Center", "Edge Local"):
            _write_image(tmp_path / split / class_name / f"{split}.jpg")
            (tmp_path / split / class_name / "ignored.jpg:Zone.Identifier").write_text(
                "metadata", encoding="utf-8"
            )

    result = validate_imagefolder_dataset(str(tmp_path))

    assert result.valid is True
    assert result.image_count == 4
    assert result.class_count == 2
    assert result.classes == ["Center", "Edge Local"]
    assert {split.name: split.image_count for split in result.splits} == {
        "train": 2,
        "val": 2,
    }


def test_prepare_imagefolder_archive_creates_deterministic_val_split(
    tmp_path: Path,
) -> None:
    for class_name in ("near full", "random"):
        for index in range(5):
            _write_image(tmp_path / class_name / f"{index}.png")

    prepared = prepare_imagefolder_archive(str(tmp_path), seed=7)
    try:
        assert prepared.image_count == 10
        assert prepared.class_names == ["near_full", "random"]
        assert prepared.split_counts == {"train": 8, "val": 2}
        with zipfile.ZipFile(prepared.archive_path) as archive:
            names = archive.namelist()
            assert any(name.startswith("dataset/train/near_full/") for name in names)
            assert any(name.startswith("dataset/val/random/") for name in names)
            assert archive.read("dataset/classes.txt").decode() == "near_full\nrandom\n"
    finally:
        Path(prepared.archive_path).unlink(missing_ok=True)


def test_normalize_class_name_matches_platform_contract() -> None:
    assert normalize_class_name("Edge Local") == "edge_local"
    assert normalize_class_name("near full") == "near_full"
