from __future__ import annotations

from app.auth_utils import (
    create_access_token,
    create_media_token,
    decode_media_token,
    decode_token,
    decode_token_safe,
    hash_password,
    verify_password,
)


def test_hash_and_verify_password() -> None:
    hashed = hash_password("secret12")
    assert verify_password("secret12", hashed)
    assert not verify_password("wrong", hashed)


def test_verify_password_empty_hash() -> None:
    assert not verify_password("secret12", None)
    assert not verify_password("secret12", "")


def test_access_token_roundtrip() -> None:
    token = create_access_token("42", {"username": "alice"})
    payload = decode_token(token)
    assert payload["sub"] == "42"
    assert payload["username"] == "alice"


def test_decode_token_safe_invalid() -> None:
    assert decode_token_safe("not-a-jwt") is None


def test_media_token_roundtrip() -> None:
    token = create_media_token("datasets/abc.jpg")
    assert decode_media_token(token) == "datasets/abc.jpg"


def test_decode_media_token_rejects_access_token() -> None:
    token = create_access_token("1")
    assert decode_media_token(token) is None
