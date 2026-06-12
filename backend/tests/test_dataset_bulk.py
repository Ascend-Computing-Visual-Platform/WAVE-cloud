"""数据集批量操作 API 端点测试。"""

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
        json={"name": "Bulk Test"},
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


# ── 标签批量操作 ────────────────────────────────────────────


def test_bulk_add_tags(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    ds = _create_dataset(client, auth_headers)
    img_id = _upload_image(client, auth_headers, ds, "tag1.jpg")

    res = client.post(
        f"/api/datasets/{ds}/images/tags",
        headers=auth_headers,
        json={"image_ids": [img_id], "tags": ["cat", "dog"], "mode": "add"},
    )
    assert res.status_code == 200
    assert res.json()["data"]["updated"] == 1

    img = db.get(DatasetImage, img_id)
    assert img is not None
    assert sorted(json.loads(img.tags_json)) == ["cat", "dog"]


def test_bulk_replace_tags(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    ds = _create_dataset(client, auth_headers)
    img_id = _upload_image(client, auth_headers, ds, "tag2.jpg")
    img = db.get(DatasetImage, img_id)
    assert img is not None
    img.tags_json = json.dumps(["old_tag"])
    db.commit()

    res = client.post(
        f"/api/datasets/{ds}/images/tags",
        headers=auth_headers,
        json={"image_ids": [img_id], "tags": ["new_tag"], "mode": "replace"},
    )
    assert res.status_code == 200

    db.refresh(img)
    assert json.loads(img.tags_json) == ["new_tag"]


def test_bulk_remove_tags(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    ds = _create_dataset(client, auth_headers)
    img_id = _upload_image(client, auth_headers, ds, "tag3.jpg")
    img = db.get(DatasetImage, img_id)
    assert img is not None
    img.tags_json = json.dumps(["a", "b", "c"])
    db.commit()

    res = client.post(
        f"/api/datasets/{ds}/images/tags",
        headers=auth_headers,
        json={"image_ids": [img_id], "tags": ["b"], "mode": "remove"},
    )
    assert res.status_code == 200

    db.refresh(img)
    assert sorted(json.loads(img.tags_json)) == ["a", "c"]


def test_bulk_tags_not_found(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    ds = _create_dataset(client, auth_headers)
    res = client.post(
        f"/api/datasets/{ds}/images/tags",
        headers=auth_headers,
        json={"image_ids": ["nonexistent"], "tags": ["x"], "mode": "add"},
    )
    assert res.status_code == 404


# ── 元数据批量操作 ──────────────────────────────────────────


def test_bulk_update_metadata(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    ds = _create_dataset(client, auth_headers)
    img_id = _upload_image(client, auth_headers, ds, "meta1.jpg")

    res = client.post(
        f"/api/datasets/{ds}/images/metadata",
        headers=auth_headers,
        json={
            "image_ids": [img_id],
            "metadata": {"source": "camera", "confidence": 0.95},
        },
    )
    assert res.status_code == 200
    assert res.json()["data"]["updated"] == 1

    img = db.get(DatasetImage, img_id)
    assert img is not None
    meta = json.loads(img.meta_json)
    assert meta["source"] == "camera"
    assert meta["confidence"] == 0.95


def test_bulk_metadata_merges_existing(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    ds = _create_dataset(client, auth_headers)
    img_id = _upload_image(client, auth_headers, ds, "meta2.jpg")
    img = db.get(DatasetImage, img_id)
    assert img is not None
    img.meta_json = json.dumps({"existing": "value"})
    db.commit()

    client.post(
        f"/api/datasets/{ds}/images/metadata",
        headers=auth_headers,
        json={"image_ids": [img_id], "metadata": {"new_key": 42}},
    )

    db.refresh(img)
    meta = json.loads(img.meta_json)
    assert meta["existing"] == "value"
    assert meta["new_key"] == 42


# ── 拆分批量操作 ────────────────────────────────────────────


def test_bulk_update_split(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    ds = _create_dataset(client, auth_headers)
    img_id = _upload_image(client, auth_headers, ds, "split1.jpg")

    res = client.post(
        f"/api/datasets/{ds}/images/split",
        headers=auth_headers,
        json={"image_ids": [img_id], "split": "train"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["data"]["updated"] == 1
    assert body["data"]["split"] == "train"

    img = db.get(DatasetImage, img_id)
    assert img is not None
    assert img.split == "train"


def test_bulk_split_invalid_value(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    ds = _create_dataset(client, auth_headers)
    res = client.post(
        f"/api/datasets/{ds}/images/split",
        headers=auth_headers,
        json={"image_ids": ["any"], "split": "invalid_split"},
    )
    assert res.status_code == 400


# ── 空图标记 ────────────────────────────────────────────────


def test_bulk_mark_empty(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    ds = _create_dataset(client, auth_headers)
    img_id = _upload_image(client, auth_headers, ds, "empty1.jpg")

    res = client.post(
        f"/api/datasets/{ds}/images/empty",
        headers=auth_headers,
        json={"image_ids": [img_id], "is_empty": True},
    )
    assert res.status_code == 200
    assert res.json()["data"]["is_empty"] is True

    img = db.get(DatasetImage, img_id)
    assert img is not None
    assert img.is_empty is True


def test_bulk_unmark_empty(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    ds = _create_dataset(client, auth_headers)
    img_id = _upload_image(client, auth_headers, ds, "empty2.jpg")
    img = db.get(DatasetImage, img_id)
    assert img is not None
    img.is_empty = True
    db.commit()

    res = client.post(
        f"/api/datasets/{ds}/images/empty",
        headers=auth_headers,
        json={"image_ids": [img_id], "is_empty": False},
    )
    assert res.status_code == 200

    db.refresh(img)
    assert img.is_empty is False


# ── 批量删除 ────────────────────────────────────────────────


def test_bulk_delete_images(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    ds = _create_dataset(client, auth_headers)
    img_id = _upload_image(client, auth_headers, ds, "delete_me.jpg")

    # 确认图片和标注任务存在
    assert db.get(DatasetImage, img_id) is not None
    task = db.execute(
        select(AnnotationTask).where(AnnotationTask.image_id == img_id)
    ).scalar_one_or_none()
    assert task is not None

    res = client.request(
        "DELETE",
        f"/api/datasets/{ds}/images",
        headers=auth_headers,
        json={"image_ids": [img_id]},
    )
    assert res.status_code == 200
    assert res.json()["data"]["deleted"] == 1

    # 图片和任务都应被删除
    assert db.get(DatasetImage, img_id) is None
    db.expire_all()
    task_after = db.execute(
        select(AnnotationTask).where(AnnotationTask.image_id == img_id)
    ).scalar_one_or_none()
    assert task_after is None


def test_bulk_delete_empty_list(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    ds = _create_dataset(client, auth_headers)
    res = client.request(
        "DELETE",
        f"/api/datasets/{ds}/images",
        headers=auth_headers,
        json={"image_ids": ["nonexistent"]},
    )
    assert res.status_code == 200
    assert res.json()["data"]["deleted"] == 0


# ── 认证要求 ────────────────────────────────────────────────


def test_bulk_endpoints_require_auth(client: TestClient) -> None:
    endpoints = [
        ("POST", "/api/datasets/fake/images/tags"),
        ("POST", "/api/datasets/fake/images/metadata"),
        ("POST", "/api/datasets/fake/images/split"),
        ("POST", "/api/datasets/fake/images/empty"),
        ("DELETE", "/api/datasets/fake/images"),
    ]
    for method, path in endpoints:
        res = client.request(method, path, json={"image_ids": []})
        assert res.status_code == 401, f"{method} {path} should require auth"
