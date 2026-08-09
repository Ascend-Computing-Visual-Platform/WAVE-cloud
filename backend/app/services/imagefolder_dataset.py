from __future__ import annotations

from dataclasses import dataclass
import hashlib
import os
from pathlib import Path
import re
import tempfile
import unicodedata
import zipfile

from app.schemas.pipeline_spec import DatasetSplitCheck, DatasetStructureCheck


IMAGE_EXTENSIONS = {".bmp", ".jpeg", ".jpg", ".png", ".webp"}
SPLIT_NAMES = ("train", "val", "test")


class ImageFolderDatasetError(ValueError):
    pass


@dataclass(frozen=True)
class ImageFolderSample:
    source: Path
    split: str
    class_name: str


@dataclass(frozen=True)
class PreparedImageFolderDataset:
    archive_path: str
    image_count: int
    class_names: list[str]
    split_counts: dict[str, int]
    archive_bytes: int

    @property
    def box_count(self) -> int:
        return 0

    def summary(self) -> dict[str, object]:
        return {
            "image_count": self.image_count,
            "box_count": 0,
            "class_names": self.class_names,
            "class_count": len(self.class_names),
            "split_counts": self.split_counts,
            "archive_bytes": self.archive_bytes,
            "dataset_format": "imagefolder",
        }


def validate_imagefolder_dataset(root_path: str) -> DatasetStructureCheck:
    root = Path(root_path).expanduser()
    try:
        samples, classes, split_counts, warnings = discover_imagefolder_samples(root)
    except ImageFolderDatasetError as exc:
        return DatasetStructureCheck(
            valid=False,
            task_type="classify",
            format="imagefolder",
            root=str(root),
            errors=[str(exc)],
        )

    splits = []
    for split in SPLIT_NAMES:
        split_samples = [sample for sample in samples if sample.split == split]
        if not split_samples:
            continue
        split_classes = sorted({sample.class_name for sample in split_samples})
        splits.append(
            DatasetSplitCheck(
                name=split,
                image_dir=str(root / split) if (root / split).is_dir() else str(root),
                image_count=len(split_samples),
                class_count=len(split_classes),
                classes=split_classes,
            )
        )
    return DatasetStructureCheck(
        valid=True,
        task_type="classify",
        format="imagefolder",
        root=str(root),
        image_count=len(samples),
        class_count=len(classes),
        classes=classes,
        splits=splits,
        warnings=warnings,
    )


def prepare_imagefolder_archive(
    root_path: str, *, seed: int = 42
) -> PreparedImageFolderDataset:
    root = Path(root_path).expanduser()
    samples, classes, split_counts, _ = discover_imagefolder_samples(root, seed=seed)
    descriptor, archive_path = tempfile.mkstemp(
        prefix="wave-imagefolder-", suffix=".zip"
    )
    os.close(descriptor)
    try:
        used_names: set[str] = set()
        with zipfile.ZipFile(
            archive_path, "w", compression=zipfile.ZIP_DEFLATED
        ) as archive:
            for index, sample in enumerate(samples):
                class_dir = normalize_class_name(sample.class_name)
                suffix = sample.source.suffix.lower()
                digest = hashlib.sha256(str(sample.source).encode("utf-8")).hexdigest()[
                    :10
                ]
                filename = f"{index:05d}_{digest}{suffix}"
                target = f"dataset/{sample.split}/{class_dir}/{filename}"
                if target in used_names:
                    raise ImageFolderDatasetError(f"Duplicate archive target: {target}")
                used_names.add(target)
                archive.write(sample.source, target)
            archive.writestr(
                "dataset/classes.txt",
                "\n".join(normalize_class_name(name) for name in classes) + "\n",
            )
        return PreparedImageFolderDataset(
            archive_path=archive_path,
            image_count=len(samples),
            class_names=[normalize_class_name(name) for name in classes],
            split_counts=split_counts,
            archive_bytes=Path(archive_path).stat().st_size,
        )
    except Exception:
        Path(archive_path).unlink(missing_ok=True)
        raise


def discover_imagefolder_samples(
    root: Path,
    *,
    seed: int = 42,
) -> tuple[list[ImageFolderSample], list[str], dict[str, int], list[str]]:
    if not root.exists():
        raise ImageFolderDatasetError(f"ImageFolder directory does not exist: {root}")
    if not root.is_dir():
        raise ImageFolderDatasetError(f"ImageFolder path is not a directory: {root}")

    has_split_dirs = any((root / split).is_dir() for split in SPLIT_NAMES)
    warnings: list[str] = []
    samples: list[ImageFolderSample] = []
    if has_split_dirs:
        for split in SPLIT_NAMES:
            split_root = root / split
            if split_root.is_dir():
                samples.extend(_samples_under(split_root, split))
        if not any(sample.split == "train" for sample in samples):
            raise ImageFolderDatasetError(
                "ImageFolder requires a non-empty train/<class>/ directory"
            )
        train_classes = {
            sample.class_name for sample in samples if sample.split == "train"
        }
        val_classes = {sample.class_name for sample in samples if sample.split == "val"}
        if val_classes and val_classes != train_classes:
            raise ImageFolderDatasetError(
                "train and val must contain the same class directories"
            )
        if not val_classes:
            samples = _split_unsplit_samples(
                [sample for sample in samples if sample.split == "train"], seed=seed
            )
            warnings.append(
                "val was missing; WAVE created a deterministic validation split"
            )
    else:
        unsplit = _samples_under(root, "train")
        samples = _split_unsplit_samples(unsplit, seed=seed)
        warnings.append(
            "No train/val directories were found; WAVE created deterministic splits"
        )

    classes = sorted({sample.class_name for sample in samples})
    if len(classes) < 2:
        raise ImageFolderDatasetError(
            "ImageFolder classification requires at least 2 classes"
        )
    normalized = [normalize_class_name(name) for name in classes]
    if len(set(normalized)) != len(normalized):
        raise ImageFolderDatasetError(
            "Class directory names collide after normalization"
        )
    split_counts = {
        split: sum(sample.split == split for sample in samples)
        for split in SPLIT_NAMES
        if any(sample.split == split for sample in samples)
    }
    return (
        sorted(
            samples, key=lambda item: (item.split, item.class_name, str(item.source))
        ),
        classes,
        split_counts,
        warnings,
    )


def normalize_class_name(value: str) -> str:
    normalized = unicodedata.normalize("NFKC", value).strip().lower()
    normalized = re.sub(r"[^\w.-]+", "_", normalized, flags=re.UNICODE)
    normalized = normalized.strip("_.-")
    if not normalized:
        raise ImageFolderDatasetError(
            f"Invalid empty class name after normalization: {value!r}"
        )
    return normalized


def _samples_under(root: Path, split: str) -> list[ImageFolderSample]:
    samples: list[ImageFolderSample] = []
    for class_dir in sorted(path for path in root.iterdir() if path.is_dir()):
        class_images = sorted(
            path for path in class_dir.rglob("*") if _is_supported_image(path)
        )
        samples.extend(
            ImageFolderSample(path, split, class_dir.name) for path in class_images
        )
    if not samples:
        raise ImageFolderDatasetError(
            f"No supported images found under class directories in {root}"
        )
    return samples


def _is_supported_image(path: Path) -> bool:
    if not path.is_file() or "zone.identifier" in path.name.casefold():
        return False
    if path.suffix.lower() not in IMAGE_EXTENSIONS:
        return False
    try:
        return path.stat().st_size > 0
    except OSError:
        return False


def _split_unsplit_samples(
    samples: list[ImageFolderSample], *, seed: int
) -> list[ImageFolderSample]:
    by_class: dict[str, list[ImageFolderSample]] = {}
    for sample in samples:
        by_class.setdefault(sample.class_name, []).append(sample)
    result: list[ImageFolderSample] = []
    for class_name, class_samples in sorted(by_class.items()):
        if len(class_samples) < 2:
            raise ImageFolderDatasetError(
                f"Class {class_name!r} needs at least 2 images when val is not provided"
            )
        ordered = sorted(
            class_samples,
            key=lambda item: hashlib.sha256(
                f"{seed}:{item.source}".encode("utf-8")
            ).hexdigest(),
        )
        val_count = max(1, round(len(ordered) * 0.2))
        val_sources = {sample.source for sample in ordered[:val_count]}
        result.extend(
            ImageFolderSample(
                sample.source,
                "val" if sample.source in val_sources else "train",
                sample.class_name,
            )
            for sample in ordered
        )
    return result
