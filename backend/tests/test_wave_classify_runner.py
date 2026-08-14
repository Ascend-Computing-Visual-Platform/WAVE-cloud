from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from tools import wave_classify  # noqa: E402
from tools import wave_train  # noqa: E402


def _write_image(path: Path, color: tuple[int, int, int]) -> None:
    from PIL import Image

    path.parent.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", (224, 224), color).save(path)


def test_classification_model_aliases_are_platform_owned() -> None:
    assert wave_classify.model_name("ResNet50") == "resnet50"
    assert wave_classify.model_name("alex-net") == "alexnet"


def test_classification_cpu_run_does_not_require_cuda(tmp_path: Path) -> None:
    captured: dict[str, object] = {}

    def fake_runtime(**kwargs):
        captured.update(kwargs)
        raise RuntimeError("stop after runtime options")

    args = argparse.Namespace(
        dataset_format="imagefolder",
        data=str(tmp_path / "data"),
        output=str(tmp_path / "output"),
        device="cpu",
    )
    for class_name in ("a", "b"):
        class_dir = tmp_path / "data" / class_name
        class_dir.mkdir(parents=True)
        (class_dir / "1.jpg").write_bytes(b"image")
        (class_dir / "2.jpg").write_bytes(b"image")

    with pytest.raises(RuntimeError, match="stop after runtime options"):
        wave_classify.run(
            args,
            print_runtime=fake_runtime,
            normalize_optimizer=wave_train.normalize_optimizer,
            export_formats=wave_train.export_formats,
            write_artifact_manifest=wave_train.write_artifact_manifest,
        )

    assert captured == {"include_ultralytics": False, "require_cuda": False}


def test_classification_runner_accepts_unsplit_imagefolder(tmp_path: Path) -> None:
    data = tmp_path / "data"
    for class_name in ("dark", "bright"):
        for index in range(2):
            (data / class_name / f"{index}.jpg").parent.mkdir(
                parents=True, exist_ok=True
            )
            (data / class_name / f"{index}.jpg").write_bytes(b"image")
    train_dir, val_dir = wave_classify.dataset_dirs(
        str(data), split_root=tmp_path / "split"
    )
    assert train_dir.is_dir()
    assert val_dir.is_dir()
    assert sorted(path.name for path in (val_dir / "dark").iterdir())


def test_classification_runner_trains_imagefolder_without_user_script(
    tmp_path: Path,
) -> None:
    pytest.importorskip("torch")
    pytest.importorskip("torchvision")
    data = tmp_path / "data"
    for split in ("train", "val"):
        _write_image(data / split / "dark" / "a.png", (8, 8, 8))
        _write_image(data / split / "bright" / "b.png", (248, 248, 248))
    output = tmp_path / "output"
    args = argparse.Namespace(
        dataset_format="imagefolder",
        data=str(data),
        output=str(output),
        device="cpu",
        seed=7,
        imgsz=224,
        batch="2",
        workers=0,
        model="alexnet",
        optimizer="adamw",
        lr=0.001,
        epochs=1,
        export="",
    )

    assert (
        wave_classify.run(
            args,
            print_runtime=lambda **kwargs: {"cuda_available": False, **kwargs},
            normalize_optimizer=wave_train.normalize_optimizer,
            export_formats=wave_train.export_formats,
            write_artifact_manifest=wave_train.write_artifact_manifest,
        )
        == 0
    )

    assert (output / "best.pt").is_file()
    assert (output / "last.pt").is_file()
    assert (output / "results.csv").is_file()
    assert json.loads((output / "classes.json").read_text()) == ["bright", "dark"]
    summary = json.loads((output / "train_summary.json").read_text())
    assert summary["status"] == "succeeded"
    assert summary["task"] == "classify"
    assert summary["train_images"] == 2
    assert summary["val_images"] == 2
    assert "val_accuracy" in summary["test_results"]
    assert (output / "artifact_manifest.json").is_file()
