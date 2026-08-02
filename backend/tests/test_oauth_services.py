from __future__ import annotations

import asyncio
from urllib.parse import parse_qs, urlparse

import httpx

from app.config import Settings
from app.services import oauth_flow, oauth_github, oauth_huawei_consumer, oauth_wechat


class _FakeResponse:
    def __init__(
        self,
        status_code: int = 200,
        data: object = None,
        text: str = "",
        headers: dict[str, str] | None = None,
    ) -> None:
        self.status_code = status_code
        self._data = data
        self.text = text
        self.headers = headers or {}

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
    client = _FakeClient(
        _FakeResponse(data={"error": "fail"}, headers={"NSP_STATUS": "5"})
    )
    info = asyncio.run(oauth_huawei_consumer.fetch_user_info(client, "token"))
    assert info is None


def test_huawei_fetch_user_info_uses_current_server_contract() -> None:
    response = _FakeResponse(data={"openID": "hw-open", "displayName": "User"})
    client = _FakeClient(response)
    info = asyncio.run(oauth_huawei_consumer.fetch_user_info(client, "token"))
    assert info == {"openID": "hw-open", "displayName": "User"}


def test_github_identity_exchange_uses_pkce_and_verified_primary_email() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if str(request.url) == oauth_github.GITHUB_TOKEN_URL:
            form = parse_qs(request.content.decode())
            assert form["code_verifier"] == ["pkce-verifier"]
            assert form["redirect_uri"] == ["https://api.example/oauth/github"]
            return httpx.Response(200, json={"access_token": "github-token"})
        if str(request.url) == oauth_github.GITHUB_USERINFO_URL:
            assert request.headers["Authorization"] == "Bearer github-token"
            return httpx.Response(
                200,
                json={
                    "id": 42,
                    "login": "octocat",
                    "name": "Octo Cat",
                    "avatar_url": "https://avatars.example/42.png",
                },
            )
        if str(request.url) == "https://api.github.com/user/emails":
            return httpx.Response(
                200,
                json=[
                    {
                        "email": "octo@example.com",
                        "primary": True,
                        "verified": True,
                    }
                ],
            )
        raise AssertionError(f"unexpected GitHub request: {request.url}")

    settings = Settings(
        github_client_id="github-id",
        github_client_secret="github-secret",
        github_redirect_uri="https://api.example/oauth/github",
    )

    async def run() -> oauth_flow.OAuthIdentity:
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await oauth_flow.exchange_provider_identity(
                client, settings, "github", "github-code", "pkce-verifier"
            )

    identity = asyncio.run(run())
    assert identity.provider_user_id == "42"
    assert identity.display_name == "Octo Cat"
    assert identity.email == "octo@example.com"


def test_wechat_identity_exchange_uses_unionid_when_available() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/sns/oauth2/access_token":
            assert request.url.params["secret"] == "wechat-secret"
            assert request.url.params["code"] == "wechat-code"
            return httpx.Response(
                200,
                json={
                    "access_token": "wechat-token",
                    "openid": "wechat-openid",
                    "unionid": "wechat-unionid",
                },
            )
        if request.url.path == "/sns/userinfo":
            assert request.url.params["openid"] == "wechat-openid"
            return httpx.Response(
                200,
                json={"nickname": "微信用户", "headimgurl": "https://wx.example/a.png"},
            )
        raise AssertionError(f"unexpected WeChat request: {request.url}")

    settings = Settings(
        wechat_app_id="wechat-id",
        wechat_app_secret="wechat-secret",
        wechat_redirect_uri="https://api.example/oauth/wechat",
    )

    async def run() -> oauth_flow.OAuthIdentity:
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await oauth_flow.exchange_provider_identity(
                client, settings, "wechat", "wechat-code"
            )

    identity = asyncio.run(run())
    assert identity.provider_user_id == "wechat-unionid"
    assert identity.display_name == "微信用户"
    assert identity.email is None


def test_huawei_identity_exchange_uses_server_userinfo_not_id_token_payload() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if str(request.url) == oauth_huawei_consumer.HUAWEI_TOKEN_URL:
            form = parse_qs(request.content.decode())
            assert form["client_secret"] == ["huawei-secret"]
            assert form["redirect_uri"] == ["https://api.example/oauth/huawei"]
            return httpx.Response(
                200,
                json={
                    "access_token": "huawei-token",
                    "id_token": "untrusted.payload.must.not.be.decoded",
                },
            )
        if str(request.url) == oauth_huawei_consumer.HUAWEI_USERINFO_URL:
            form = parse_qs(request.content.decode())
            assert form["access_token"] == ["huawei-token"]
            return httpx.Response(
                200,
                json={
                    "openID": "huawei-openid",
                    "unionID": "huawei-unionid",
                    "displayName": "华为用户",
                },
            )
        raise AssertionError(f"unexpected Huawei request: {request.url}")

    settings = Settings(
        huawei_consumer_client_id="huawei-id",
        huawei_consumer_client_secret="huawei-secret",
        huawei_consumer_redirect_uri="https://api.example/oauth/huawei",
    )

    async def run() -> oauth_flow.OAuthIdentity:
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await oauth_flow.exchange_provider_identity(
                client, settings, "huawei-consumer", "huawei-code"
            )

    identity = asyncio.run(run())
    assert identity.provider_user_id == "huawei-unionid"
    assert identity.display_name == "华为用户"
