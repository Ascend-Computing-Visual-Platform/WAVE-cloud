from __future__ import annotations

import json

from sqlalchemy.orm import Session

from app.config import Settings
from app.db_models import AnnotationTask, Dataset, DatasetImage
from app.schemas.task_spec import TaskSpec
from app.services import aliyun_project_training as service
from app.storage_local import write_local_file


def _add_annotated_image(db: Session, dataset_id: str, index: int) -> None:
    key = write_local_file(
        f"datasets/{dataset_id}/aliyun-{index}.jpg",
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


def test_prepare_aliyun_yolo_training_uploads_dataset_code_and_output_prefix(
    db: Session, monkeypatch
) -> None:
    dataset = Dataset(owner_id=7, name="Alibaba tiny set")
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
        content_type: str | None,
        settings: Settings,
    ) -> None:
        _ = content_type, settings
        uploaded.append((bucket, key, len(data)))

    monkeypatch.setattr(service, "_put_object", fake_put)
    task_spec = TaskSpec(
        task_type="detect",
        dataset={"id": dataset.id, "version_id": "v1", "format": "yolo"},
        model={"name": "yolo26"},
        train={"epochs": 1, "batch": 2, "imgsz": 320},
        export={"formats": ["onnx"]},
    )
    settings = Settings(
        aliyun_region="cn-hangzhou",
        aliyun_access_key_id="test-ak",
        aliyun_access_key_secret="test-sk",
        aliyun_oss_data_uri="oss://data-bucket/base-data/",
        aliyun_oss_artifact_uri="oss://artifact-bucket/base-output/",
    )

    prepared = service.prepare_aliyun_yolo_training(
        db, 7, task_spec, "run-key", settings
    )

    keys = {key for _, key, _ in uploaded}
    assert prepared.image_count == 2
    assert prepared.box_count == 2
    assert prepared.object_count == 8
    assert prepared.data_uri == (
        "oss://data-bucket.oss-cn-hangzhou-internal.aliyuncs.com/"
        f"base-data/wave/datasets/{dataset.id}/v1/"
    )
    assert prepared.artifact_uri == (
        "oss://artifact-bucket.oss-cn-hangzhou-internal.aliyuncs.com/"
        "base-output/wave/jobs/wave-detect-run-key/output/"
    )
    assert f"base-data/wave/datasets/{dataset.id}/v1/data.yaml" in keys
    assert any("/images/train/" in key for key in keys)
    assert any("/images/val/" in key for key in keys)
    assert any(key.endswith("/code/aliyun_yolo_train.py") for key in keys)
    assert any(key.endswith("/code/wave_train.py") for key in keys)
    assert any(key.endswith("/code/wave_classify.py") for key in keys)
    assert "python /mnt/data/code/aliyun_yolo_train.py" in prepared.command
    assert "--output /mnt/output" in prepared.command
