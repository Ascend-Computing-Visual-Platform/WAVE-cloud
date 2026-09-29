"""模型自动标注的结果必须能被导出（JSON / XML）。

回归：自动标注此前只把检测框返回给前端内存 store，从不写 ``AnnotationTask``，
而导出（JSON/COCO/XML）只读 ``AnnotationTask.annotation_json``，于是模型标注过的
图像导出时是空的。本测试打桩 GPU 服务，断言走完 auto-annotate 端点后导出确实
带上模型框，且模型空结果的图不会被清空。
"""

from __future__ import annotations

import base64
import io
import json
import zipfile

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.auth_utils import create_access_token
from app.config import get_settings
from app.db_models import (
    AnnotationTask,
    Dataset,
    DatasetImage,
    Project,
    User,
    Workspace,
    WorkspaceMember,
)


def _setup(db: Session, image_names: list[str]):
    owner = User(username="autoann", password_hash="x", email="autoann@test.com")
    db.add(owner)
    db.flush()
    ws = Workspace(slug="autoann-ws", display_name="AutoAnn", owner_id=owner.id)
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=owner.id, role="owner"))
    project = Project(
        workspace_id=ws.id,
        name="AutoAnn",
        slug="autoann",
        visibility="private",
        created_by=owner.id,
    )
    db.add(project)
    db.flush()
    dataset = Dataset(owner_id=owner.id, name="autoann-ds", wave_project_id=project.id)
    db.add(dataset)
    db.flush()
    images = []
    for name in image_names:
        img = DatasetImage(dataset_id=dataset.id, filename=name, storage_key=name)
        db.add(img)
        db.flush()
        images.append(img)
    db.commit()
    headers = {"Authorization": f"Bearer {create_access_token(str(owner.id))}"}
    return ws, project, dataset, images, headers


def _stub_gpu(monkeypatch, detections: dict[str, list[dict]], sizes: dict[str, dict]):
    monkeypatch.setenv("WAVE_ANNOTATOR_URL", "http://annotator.test")
    get_settings.cache_clear()

    flat = [
        {"image_id": image_id, "class": "cat", "confidence": 0.9, **box}
        for image_id, boxes in detections.items()
        for box in boxes
    ]
    result = {
        "annotations": flat,
        "annotated_count": sum(1 for boxes in detections.values() if boxes),
        "review_queue": [],
        "image_sizes": sizes,
    }

    def fake_run(*_args, **_kwargs):
        return result

    monkeypatch.setattr(
        "app.services.auto_annotation_client.run_auto_annotation", fake_run
    )


def test_auto_annotated_images_are_exported(
    db: Session, client: TestClient, monkeypatch
) -> None:
    ws, project, dataset, images, headers = _setup(db, ["a.jpg", "empty.jpg"])
    _stub_gpu(
        monkeypatch,
        detections={images[0].id: [{"x": 10, "y": 20, "w": 100, "h": 50}]},
        sizes={
            images[0].id: {"width": 640, "height": 480},
            images[1].id: {"width": 640, "height": 480},
        },
    )

    res = client.post(
        f"/api/workspaces/{ws.slug}/projects/{project.slug}/auto-annotate",
        headers=headers,
        json={"image_ids": [images[0].id, images[1].id]},
    )
    assert res.status_code == 200, res.text
    assert res.json()["data"]["persisted_count"] == 1

    # 模型框已落库，坐标为像素 x1/y1/x2/y2，状态 completed
    task = db.query(AnnotationTask).filter_by(image_id=images[0].id).one()
    assert task.status == "completed"
    stored = json.loads(task.annotation_json)
    shape = stored["result"][0]
    assert shape["type"] == "rectanglelabels"
    assert shape["value"]["label"] == "cat"
    assert (
        shape["value"]["x1"],
        shape["value"]["y1"],
        shape["value"]["x2"],
        shape["value"]["y2"],
    ) == (10.0, 20.0, 110.0, 70.0)

    # JSON 导出带上模型框
    data = client.get(f"/api/datasets/{dataset.id}/export", headers=headers).json()[
        "data"
    ]
    assert data["file_count"] == 1
    exported = data["images"][0]
    assert exported["image_id"] == images[0].id
    assert len(exported["annotations"]) == 1

    # XML 导出同样带上
    xdata = client.get(
        f"/api/datasets/{dataset.id}/export?format=xml", headers=headers
    ).json()["data"]
    assert xdata["file_count"] == 1
    with zipfile.ZipFile(io.BytesIO(base64.b64decode(xdata["content_base64"]))) as zf:
        xml = zf.read("a.xml").decode()
    assert "<name>cat</name>" in xml


def test_model_empty_result_keeps_existing_annotation(
    db: Session, client: TestClient, monkeypatch
) -> None:
    """模型对某图没检测到目标时，不能抹掉该图已有的人工标注。"""
    ws, project, dataset, images, headers = _setup(db, ["has-human.jpg"])
    db.add(
        AnnotationTask(
            dataset_id=dataset.id,
            image_id=images[0].id,
            status="completed",
            annotation_json=json.dumps(
                {
                    "version": 1,
                    "image_id": images[0].id,
                    "width": 640,
                    "height": 480,
                    "result": [
                        {
                            "type": "rectanglelabels",
                            "value": {
                                "label": "human",
                                "x1": 1,
                                "y1": 2,
                                "x2": 3,
                                "y2": 4,
                            },
                        }
                    ],
                }
            ),
        )
    )
    db.commit()
    _stub_gpu(
        monkeypatch,
        detections={images[0].id: []},
        sizes={images[0].id: {"width": 640, "height": 480}},
    )

    res = client.post(
        f"/api/workspaces/{ws.slug}/projects/{project.slug}/auto-annotate",
        headers=headers,
        json={"image_ids": [images[0].id]},
    )
    assert res.status_code == 200, res.text
    assert res.json()["data"]["persisted_count"] == 0

    db.expire_all()
    task = db.query(AnnotationTask).filter_by(image_id=images[0].id).one()
    assert json.loads(task.annotation_json)["result"][0]["value"]["label"] == "human"
