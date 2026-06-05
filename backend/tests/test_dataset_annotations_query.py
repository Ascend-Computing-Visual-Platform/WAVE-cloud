from __future__ import annotations

import json
from io import BytesIO

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import AnnotationTask, DatasetImage


def _create_dataset(client: TestClient, headers: dict[str, str]) -> str:
    res = client.post(
        "/api/datasets/",
        headers=headers,
        json={"name": "Annotation Query"},
    )
    return res.json()["data"]["id"]


def _upload_image(
    client: TestClient,
    headers: dict[str, str],
    dataset_id: str,
    filename: str,
) -> str:
    res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=headers,
        files={"file": (filename, BytesIO(b"data"), "image/jpeg")},
    )
    return res.json()["data"]["image_id"]


def test_query_image_annotations(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    dataset_id = _create_dataset(client, auth_headers)
    image_id = _upload_image(client, auth_headers, dataset_id, "annotated.jpg")

    task = db.execute(
        select(AnnotationTask).where(AnnotationTask.image_id == image_id)
    ).scalar_one()
    task.status = "completed"
    task.annotation_json = json.dumps(
        {
            "width": 640,
            "height": 480,
            "result": [
                {
                    "type": "rectanglelabels",
                    "id": "box-1",
                    "value": {
                        "label": "cat",
                        "x1": 10,
                        "y1": 20,
                        "x2": 110,
                        "y2": 120,
                    },
                }
            ],
        }
    )
    db.commit()

    res = client.post(
        f"/api/datasets/{dataset_id}/images/annotations/query",
        headers=auth_headers,
        json={"image_ids": [image_id]},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert image_id in body["data"]["annotations"]
    assert body["data"]["annotations"][image_id]["width"] == 640

    img = db.get(DatasetImage, image_id)
    assert img is not None
