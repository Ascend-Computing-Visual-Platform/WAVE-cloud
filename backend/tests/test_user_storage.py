from __future__ import annotations

from types import SimpleNamespace

import pytest

from app.services.obs import ObsCredentials
from app.services.user_storage import UserStorage


def test_user_storage_scopes_keys_by_user_and_uses_local_fallback(
    monkeypatch,
) -> None:
    writes: list[tuple[str, bytes, str | None]] = []
    monkeypatch.setattr(
        "app.services.user_storage.get_user_obs_credentials", lambda _db, _user: None
    )
    monkeypatch.setattr(
        "app.services.user_storage.write_local_file",
        lambda key, data, content_type: writes.append((key, data, content_type)),
    )

    storage = UserStorage(SimpleNamespace(), SimpleNamespace(id=7, username="tester"))
    stored = storage.put_bytes("models/model.pt", b"model", "application/octet-stream")

    assert stored.backend == "local"
    assert stored.key == "users/tester-7/models/model.pt"
    assert writes == [
        ("users/tester-7/models/model.pt", b"model", "application/octet-stream")
    ]


def test_user_storage_uses_only_owners_obs_credentials(monkeypatch) -> None:
    credentials = ObsCredentials(
        access_key="owner-ak",
        secret_key="owner-sk",
        obs_url="https://owner-bucket.obs.cn-east-3.myhuaweicloud.com",
    )
    monkeypatch.setattr(
        "app.services.user_storage.get_user_obs_credentials",
        lambda _db, user: credentials if user.id == 11 else None,
    )
    uploads: list[tuple[str, bytes, str | None]] = []
    monkeypatch.setattr(
        "app.services.user_storage.UserObsClient.put_object_bytes",
        lambda _self, key, data, content_type: uploads.append(
            (key, data, content_type)
        ),
    )

    owner_storage = UserStorage(
        SimpleNamespace(), SimpleNamespace(id=11, username="alice")
    )
    other_storage = UserStorage(
        SimpleNamespace(), SimpleNamespace(id=12, username="alice")
    )
    stored = owner_storage.put_bytes("datasets/image.jpg", b"image", "image/jpeg")

    assert owner_storage.backend == "obs"
    assert other_storage.backend == "local"
    assert stored.key == "users/alice-11/datasets/image.jpg"
    assert uploads == [("users/alice-11/datasets/image.jpg", b"image", "image/jpeg")]


def test_user_storage_scopes_obs_presign_and_delete(monkeypatch) -> None:
    credentials = ObsCredentials(
        access_key="owner-ak",
        secret_key="owner-sk",
        obs_url="https://owner-bucket.obs.cn-east-3.myhuaweicloud.com",
    )
    monkeypatch.setattr(
        "app.services.user_storage.get_user_obs_credentials",
        lambda _db, _user: credentials,
    )
    presigned: list[str] = []
    deleted: list[str] = []
    monkeypatch.setattr(
        "app.services.user_storage.UserObsClient.presign_get_url",
        lambda _self, key, _expires: presigned.append(key) or "https://signed",
    )
    monkeypatch.setattr(
        "app.services.user_storage.UserObsClient.delete_object",
        lambda _self, key: deleted.append(key) or True,
    )
    storage = UserStorage(SimpleNamespace(), SimpleNamespace(id=11, username="alice"))

    assert storage.presign_get_url("models/model.onnx") == "https://signed"
    assert storage.delete("models/model.onnx") is True
    assert presigned == ["users/alice-11/models/model.onnx"]
    assert deleted == ["users/alice-11/models/model.onnx"]


def test_user_storage_does_not_presign_local_objects(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.services.user_storage.get_user_obs_credentials", lambda _db, _user: None
    )
    storage = UserStorage(SimpleNamespace(), SimpleNamespace(id=3, username="tester"))

    assert storage.presign_get_url("users/3/models/model.pt") is None


def test_user_storage_sanitizes_username_for_storage_prefix(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.services.user_storage.get_user_obs_credentials", lambda _db, _user: None
    )
    storage = UserStorage(
        SimpleNamespace(), SimpleNamespace(id=9, username="  张 三/test  ")
    )

    assert storage.scoped_key("datasets/image.jpg") == (
        "users/张-三-test-9/datasets/image.jpg"
    )


def test_user_storage_does_not_prefix_already_scoped_key_twice(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.services.user_storage.get_user_obs_credentials", lambda _db, _user: None
    )
    storage = UserStorage(SimpleNamespace(), SimpleNamespace(id=7, username="tester"))

    key = "users/tester-7/models/model.pt"
    assert storage.scoped_key(key) == key


@pytest.mark.parametrize(
    "key",
    ["../other/file.pt", "models\\file.pt", "users/other-9/model.pt"],
)
def test_user_storage_rejects_unsafe_or_foreign_keys(monkeypatch, key: str) -> None:
    monkeypatch.setattr(
        "app.services.user_storage.get_user_obs_credentials", lambda _db, _user: None
    )
    storage = UserStorage(SimpleNamespace(), SimpleNamespace(id=7, username="tester"))

    with pytest.raises(ValueError):
        storage.scoped_key(key)


def test_storage_proxy_upload_is_owner_scoped(client, auth_headers) -> None:
    response = client.post(
        "/api/storage/objects?key=models/test.onnx",
        headers=auth_headers,
        files={"file": ("test.onnx", b"onnx-data", "application/octet-stream")},
    )

    assert response.status_code == 201
    data = response.json()["data"]
    assert data["key"].startswith("users/testuser-")
    assert data["key"].endswith("/models/test.onnx")
    assert data["backend"] == "local"
    assert data["sha256"] == (
        "aeb073cc23dc6610168ab6c0c4923be943bacd7f9ebb893570b904925057ced7"
    )


def test_storage_proxy_rejects_cross_user_key(client, auth_headers) -> None:
    response = client.post(
        "/api/storage/objects?key=users/another-999/models/test.onnx",
        headers=auth_headers,
        files={"file": ("test.onnx", b"onnx-data", "application/octet-stream")},
    )

    assert response.status_code == 422
