from __future__ import annotations

import asyncio
import base64
import json
from urllib.parse import parse_qs, urlparse

from app.services import oauth_github, oauth_huawei_consumer, oauth_wechat


class _FakeResponse:
    def __init__(
        self, status_code: int = 200, data: object = None, text: str = ""
    ) -> None:
        self.status_code = status_code
        self._data = data
        self.text = text

    def json(self) -> object:
        if isinstance(self._data, Exception):
            raise self._data
        return self._data


class _FakeClient:
    def __init__(self, response: _FakeResponse) -> None:
        self._response = response

    async def get(self, *_args, **_kwargs) -> _FakeResponse:
        return self._response

    async def post(self, *_args, **_kwargs) -> _FakeResponse:
        return self._response


def test_github_build_authorize_url_contains_expected_params() -> None:
    url = oauth_github.build_authorize_url("cid", "https://cb.example", "state1")
    parsed = urlparse(url)
    params = parse_qs(parsed.query)
    assert parsed.scheme == "https"
    assert params["client_id"] == ["cid"]
    assert params["redirect_uri"] == ["https://cb.example"]
    assert params["scope"] == ["read:user user:email"]
    assert params["state"] == ["state1"]


def test_github_exchange_code_http_error() -> None:
    client = _FakeClient(_FakeResponse(status_code=500, text="server error"))
    data = asyncio.run(oauth_github.exchange_code(client, "code", "cid", "secret"))
    assert "error" in data
    assert "500" in data["error"]


def test_github_exchange_code_api_error() -> None:
    client = _FakeClient(_FakeResponse(data={"error": "bad_verification_code"}))
    data = asyncio.run(oauth_github.exchange_code(client, "code", "cid", "secret"))
    assert data["error"].startswith("GitHub error:")


def test_github_fetch_user_email_primary_verified() -> None:
    emails = [
        {"email": "a@example.com", "primary": False, "verified": True},
        {"email": "b@example.com", "primary": True, "verified": True},
    ]
    client = _FakeClient(_FakeResponse(data=emails))
    email = asyncio.run(oauth_github.fetch_user_email(client, "token"))
    assert email == "b@example.com"


def test_github_fetch_user_email_returns_none_when_no_primary_verified() -> None:
    emails = [{"email": "a@example.com", "primary": True, "verified": False}]
    client = _FakeClient(_FakeResponse(data=emails))
    email = asyncio.run(oauth_github.fetch_user_email(client, "token"))
    assert email is None


def test_wechat_build_authorize_url_contains_expected_params() -> None:
    url = oauth_wechat.build_authorize_url("appid", "https://cb.example", "s1")
    parsed = urlparse(url)
    params = parse_qs(parsed.query)
    assert parsed.fragment == "wechat_redirect"
    assert params["appid"] == ["appid"]
    assert params["redirect_uri"] == ["https://cb.example"]
    assert params["scope"] == ["snsapi_login"]
    assert params["state"] == ["s1"]


def test_wechat_exchange_code_returns_error_for_errcode() -> None:
    client = _FakeClient(
        _FakeResponse(data={"errcode": 40029, "errmsg": "invalid code"})
    )
    data = asyncio.run(oauth_wechat.exchange_code(client, "c", "id", "sec"))
    assert "error" in data
    assert "40029" in data["error"]


def test_wechat_fetch_user_info_returns_none_on_error() -> None:
    client = _FakeClient(_FakeResponse(data={"errcode": 1, "errmsg": "fail"}))
    data = asyncio.run(oauth_wechat.fetch_user_info(client, "token", "openid"))
    assert data is None


def test_huawei_exchange_code_http_error() -> None:
    client = _FakeClient(_FakeResponse(status_code=401, text="unauthorized"))
    data = asyncio.run(
        oauth_huawei_consumer.exchange_code(
            client, "code", "cid", "secret", "https://cb.example"
        )
    )
    assert "error" in data
    assert "401" in data["error"]


def test_huawei_fetch_user_info_returns_none_for_nsp_status_error() -> None:
    client = _FakeClient(_FakeResponse(data={"NSP_STATUS": 5}))
    info = asyncio.run(oauth_huawei_consumer.fetch_user_info(client, "token"))
    assert info is None


def test_huawei_decode_id_token_simple_invalid_format() -> None:
    payload = asyncio.run(oauth_huawei_consumer.decode_id_token_simple("not.jwt"))
    assert payload is None


def test_huawei_decode_id_token_simple_valid_payload() -> None:
    header = base64.urlsafe_b64encode(b'{"alg":"none"}').decode().rstrip("=")
    body = (
        base64.urlsafe_b64encode(json.dumps({"sub": "u1"}).encode())
        .decode()
        .rstrip("=")
    )
    token = f"{header}.{body}.sig"
    payload = asyncio.run(oauth_huawei_consumer.decode_id_token_simple(token))
    assert payload == {"sub": "u1"}
