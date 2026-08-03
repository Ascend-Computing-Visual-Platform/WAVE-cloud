from __future__ import annotations

from types import SimpleNamespace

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
