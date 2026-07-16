from __future__ import annotations

import json
from pathlib import Path
import zipfile

import httpx
import pytest
from sqlalchemy.orm import Session

from app.config import Settings
from app.db_models import AnnotationTask, Dataset, DatasetImage
from app.schemas.task_spec import TaskSpec
from app.services.autodl_project_training import (
    AutoDLProjectTrainingError,
    _connect_ssh_with_retry,
    _resolve_remote_python,
    prepare_autodl_yolo_dataset,
)
from app.services.compute_providers.autodl import AutoDLClient
from app.storage_local import write_local_file


def _add_annotated_image(db: Session, dataset_id: str, index: int) -> None:
    key = write_local_file(
        f"datasets/{dataset_id}/image-{index}.jpg",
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


def test_prepare_autodl_yolo_dataset_builds_archive(db: Session) -> None:
    dataset = Dataset(owner_id=7, name="Tiny drone set")
    db.add(dataset)
    db.flush()
    _add_annotated_image(db, dataset.id, 1)
    _add_annotated_image(db, dataset.id, 2)
    db.commit()
    task_spec = TaskSpec(
        task_type="detect",
        dataset={"id": dataset.id, "format": "yolo"},
        model={"name": "yolov11"},
        train={"epochs": 2, "batch": 4, "imgsz": 320},
    )

    prepared = prepare_autodl_yolo_dataset(db, 7, task_spec)
    try:
        assert prepared.image_count == 2
        assert prepared.box_count == 2
        assert prepared.class_names == ["drone"]
        with zipfile.ZipFile(prepared.archive_path) as archive:
            names = archive.namelist()
            assert "dataset/data.yaml" in names
            assert any(name.startswith("dataset/images/train/") for name in names)
            assert any(name.startswith("dataset/images/val/") for name in names)
            label_name = next(
                name for name in names if name.startswith("dataset/labels/train/")
            )
            assert archive.read(label_name).decode().strip() == (
                "0 0.30000000 0.30000000 0.40000000 0.40000000"
            )
    finally:
        Path(prepared.archive_path).unlink(missing_ok=True)


def test_prepare_autodl_yolo_dataset_rejects_empty(db: Session) -> None:
    dataset = Dataset(owner_id=7, name="Empty")
    db.add(dataset)
    db.commit()
    task_spec = TaskSpec(
        task_type="detect",
        dataset={"id": dataset.id, "format": "yolo"},
        model={"name": "yolov11"},
    )

    with pytest.raises(AutoDLProjectTrainingError, match="At least 2"):
        prepare_autodl_yolo_dataset(db, 7, task_spec)


def test_autodl_status_and_snapshot_use_query_parameters() -> None:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(
            200, json={"code": "Success", "data": "running", "msg": ""}
        )

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        client = AutoDLClient(Settings(autodl_token="secret-token"), client=http_client)
        client.status("pro-status")
        client.snapshot("pro-snapshot")

    assert [request.url.params["instance_uuid"] for request in requests] == [
        "pro-status",
        "pro-snapshot",
    ]
    assert all(request.content == b"" for request in requests)


def test_connect_ssh_retries_until_port_is_ready(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    attempts: list[FakeSSHClient] = []

    class FakeSSHClient:
        def __init__(self) -> None:
            self.closed = False
            attempts.append(self)

        def set_missing_host_key_policy(self, policy: object) -> None:
            _ = policy

        def connect(self, **kwargs: object) -> None:
            _ = kwargs
            if len(attempts) < 3:
                raise OSError("port not ready")

        def close(self) -> None:
            self.closed = True

    class FakeParamiko:
        SSHException = RuntimeError
        SSHClient = FakeSSHClient

        @staticmethod
        def AutoAddPolicy() -> object:
            return object()

    monkeypatch.setattr(
        "app.services.autodl_project_training._update_session",
        lambda *args, **kwargs: None,
    )
    monkeypatch.setattr(
        "app.services.autodl_project_training.time.sleep",
        lambda seconds: None,
    )
    connected = _connect_ssh_with_retry(
        FakeParamiko,
        {
            "proxy_host": "connect.autodl.test",
            "ssh_port": 12345,
            "root_password": "secret",
        },
        "session-test",
        30,
    )

    assert connected is attempts[2]
    assert attempts[0].closed is True
    assert attempts[1].closed is True
    assert attempts[2].closed is False


def test_resolve_remote_python_uses_discovered_absolute_path(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        "app.services.autodl_project_training._run_remote_command",
        lambda *args, **kwargs: "/root/miniconda3/bin/python\n",
    )

    assert _resolve_remote_python(object()) == "/root/miniconda3/bin/python"
