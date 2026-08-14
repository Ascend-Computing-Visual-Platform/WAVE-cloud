from __future__ import annotations

import json
import importlib.util
from pathlib import Path

from sqlalchemy.orm import Session

from app.config import Settings
from app.db_models import AnnotationTask, Dataset, DatasetImage, User
from app.schemas.task_spec import TaskSpec
from app.services import modelarts_project_training as service
from app.storage_local import write_local_file


def _load_modelarts_runner():
    path = Path(__file__).resolve().parents[2] / "tools" / "modelarts_yolo_train.py"
    spec = importlib.util.spec_from_file_location("modelarts_yolo_train", path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _load_wave_runner():
    path = Path(__file__).resolve().parents[2] / "tools" / "wave_train.py"
    spec = importlib.util.spec_from_file_location("wave_train", path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _add_annotated_image(db: Session, dataset_id: str, index: int) -> None:
    key = write_local_file(
        f"datasets/{dataset_id}/modelarts-{index}.jpg",
        f"image-{index}".encode(),
        "image/jpeg",
    )
    image = DatasetImage(
        dataset_id=dataset_id,
        filename=f"image-{index}.jpg",
        storage_key=key,
        content_type="image/jpeg",
    )
    db.add(image)
    db.flush()
    annotation = {
        "version": 1,
        "image_id": image.id,
        "width": 100,
        "height": 50,
        "result": [
            {
                "type": "rectanglelabels",
                "value": {
                    "label": "drone",
                    "x1": 10,
                    "y1": 5,
                    "x2": 50,
                    "y2": 25,
                },
            }
        ],
    }
    db.add(
        AnnotationTask(
            dataset_id=dataset_id,
            image_id=image.id,
            status="completed",
            annotation_json=json.dumps(annotation),
        )
    )


def test_prepare_modelarts_yolo_training_uploads_dataset_and_code(
    db: Session, monkeypatch
) -> None:
    user = User(
        username="modelarts-owner",
        password_hash="test-only",
        email="modelarts-owner@example.com",
    )
    db.add(user)
    db.flush()
    dataset = Dataset(owner_id=user.id, name="ModelArts tiny set")
    db.add(dataset)
    db.flush()
    _add_annotated_image(db, dataset.id, 1)
    _add_annotated_image(db, dataset.id, 2)
    db.commit()
    uploaded: list[tuple[str, str, int]] = []

    def fake_put(
        bucket: str,
        key: str,
        data: bytes,
        content_type: str | None = None,
        *,
        region: str | None = None,
        settings: Settings | None = None,
    ) -> None:
        _ = content_type, region, settings
        uploaded.append((bucket, key, len(data)))

    monkeypatch.setattr(service, "put_bucket_object_bytes", fake_put)
    task_spec = TaskSpec(
        task_type="detect",
        dataset={"id": dataset.id, "version_id": "v1", "format": "yolo"},
        model={"name": "yolov11"},
        train={"epochs": 2, "batch": 4, "imgsz": 320},
    )

    prepared = service.prepare_modelarts_yolo_training(
        db,
        user.id,
        task_spec,
        "run-key",
        Settings(
            huawei_obs_data_bucket="data-bucket",
            huawei_obs_code_uri="obs://code-bucket/wave/code/yolo",
        ),
    )

    keys = {key for _, key, _ in uploaded}
    assert prepared.image_count == 2
    assert prepared.box_count == 2
    assert prepared.object_count == 5
    assert prepared.data_uri == f"obs://data-bucket/wave/datasets/{dataset.id}/v1/"
    assert prepared.boot_file == "modelarts_yolo_train.py"
    assert f"wave/datasets/{dataset.id}/v1/data.yaml" in keys
    assert any("/images/train/" in key for key in keys)
    assert any("/images/val/" in key for key in keys)
    assert "wave/code/yolo/modelarts_yolo_train.py" in keys
    assert "wave/code/yolo/wave_train.py" in keys
    assert "wave/code/yolo/wave_classify.py" in keys


def test_prepare_modelarts_classification_uploads_imagefolder(
    db: Session, monkeypatch, tmp_path: Path
) -> None:
    user = User(
        username="classification-owner",
        password_hash="test-only",
        email="classification-owner@example.com",
    )
    db.add(user)
    db.flush()
    for split in ("train", "val"):
        for class_name in ("Center", "Edge Local"):
            class_dir = tmp_path / split / class_name
            class_dir.mkdir(parents=True)
            (class_dir / f"{split}.jpg").write_bytes(b"image")
    uploaded: list[tuple[str, str, int]] = []

    def fake_put(
        bucket: str,
        key: str,
        data: bytes,
        content_type: str | None = None,
        *,
        region: str | None = None,
        settings: Settings | None = None,
    ) -> None:
        _ = content_type, region, settings
        uploaded.append((bucket, key, len(data)))

    monkeypatch.setattr(service, "put_bucket_object_bytes", fake_put)
    task_spec = TaskSpec(
        task_type="classify",
        dataset={
            "id": "demo-5",
            "format": "imagefolder",
            "local_path": str(tmp_path),
        },
        model={"name": "resnet50"},
        train={"epochs": 1, "batch": 4, "imgsz": 224},
    )

    prepared = service.prepare_modelarts_training(
        db,
        user.id,
        task_spec,
        "classify-run",
        Settings(
            huawei_obs_data_bucket="data-bucket",
            huawei_obs_code_uri="obs://code-bucket/wave/code/classify",
        ),
    )

    keys = {key for _, key, _ in uploaded}
    assert prepared.image_count == 4
    assert prepared.box_count == 0
    assert prepared.class_names == ["center", "edge_local"]
    assert any("/train/center/" in key for key in keys)
    assert any("/val/edge_local/" in key for key in keys)
    assert "wave/code/classify/wave_classify.py" in keys


def test_modelarts_runner_uses_python37_compatible_yolo() -> None:
    runner = _load_modelarts_runner()

    assert runner.ultralytics_requirement((3, 7)) == "ultralytics==8.0.100"
    assert runner.runtime_requirements((3, 7)) == ["numpy==1.21.6"]
    assert runner.export_requirements("onnx", (3, 7)) == [
        "onnx==1.14.1",
        "protobuf==3.20.3",
    ]
    assert runner.export_requirements("torchscript", (3, 7)) == []
    assert runner.compatible_model_name("yolov11", (3, 7)) == "yolov8n.yaml"
    assert runner.compatible_model_name("yolo26n.yaml", (3, 7)) == "yolov8n.yaml"
    assert runner.compatible_model_name("yolov8n.yaml", (3, 7)) == "yolov8n.yaml"
    assert runner.ultralytics_requirement((3, 10)) == "ultralytics==8.3.40"
    assert runner.runtime_requirements((3, 10)) == []
    assert runner.export_requirements("onnx", (3, 10)) == ["onnx>=1.16.0"]
    assert runner.compatible_model_name("yolov11", (3, 10)) == "yolov11"
    assert runner.modelarts_runner_flags() == ["--disable-amp"]


def test_wave_runner_normalizes_legacy_ultralytics_optimizer_names() -> None:
    runner = _load_wave_runner()

    assert runner.normalize_optimizer("adamw") == "AdamW"
    assert runner.normalize_optimizer("ADAM") == "Adam"
    assert runner.normalize_optimizer("sgd") == "SGD"
    assert runner.normalize_optimizer("rmsprop") == "RMSProp"
    assert runner.normalize_optimizer("auto") == "auto"


def test_wave_runner_accepts_legacy_export_path_lists(tmp_path: Path) -> None:
    runner = _load_wave_runner()
    exported = tmp_path / "best.onnx"
    exported.write_bytes(b"onnx")

    assert runner.exported_paths([str(exported)]) == [exported]


def test_wave_runner_writes_sha256_artifact_manifest(tmp_path: Path) -> None:
    runner = _load_wave_runner()
    (tmp_path / "best.onnx").write_bytes(b"onnx-model")
    (tmp_path / "results.csv").write_text("epoch,loss\n1,0.5\n", encoding="utf-8")
    cache_dir = tmp_path / ".ultralytics"
    cache_dir.mkdir()
    (cache_dir / "cache.json").write_text("{}", encoding="utf-8")

    manifest = runner.write_artifact_manifest(tmp_path)

    entries = {item["path"]: item for item in manifest["artifacts"]}
    assert manifest["algorithm"] == "sha256"
    assert entries["best.onnx"]["size_bytes"] == 10
    assert len(entries["best.onnx"]["sha256"]) == 64
    assert "artifact_manifest.json" not in entries
    assert ".ultralytics/cache.json" not in entries
