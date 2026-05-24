from __future__ import annotations

import asyncio

import pytest
from jose import jwt

from app.config import Settings
from app.services import oidc


class _FakeResponse:
    def __init__(self, status_code: int = 200, data: object = None) -> None:
        self.status_code = status_code
        self._data = data

    def json(self) -> object:
        if isinstance(self._data, Exception):
            raise self._data
        return self._data


class _FakeClient:
    def __init__(self, response: _FakeResponse) -> None:
        self._response = response
        self.calls = 0

    async def get(self, *_args, **_kwargs) -> _FakeResponse:
        self.calls += 1
        return self._response


@pytest.fixture(autouse=True)
def _clear_oidc_caches() -> None:
    oidc._discovery_cache.clear()
    oidc._jwks_cache.clear()


def test_merge_oidc_endpoints_prefers_explicit_settings() -> None:
    settings = Settings(
        oidc_authorization_endpoint="https://explicit/auth",
        oidc_token_endpoint="https://explicit/token",
        oidc_userinfo_endpoint="https://explicit/userinfo",
        oidc_jwks_uri="https://explicit/jwks",
    )
    merged = oidc.merge_oidc_endpoints(
        settings, "https://issuer.example", {"issuer": "x"}
    )
    assert merged["authorization_endpoint"] == "https://explicit/auth"
    assert merged["token_endpoint"] == "https://explicit/token"
    assert merged["userinfo_endpoint"] == "https://explicit/userinfo"
    assert merged["jwks_uri"] == "https://explicit/jwks"
    assert merged["issuer"] == "https://issuer.example"
    assert merged["issuer_identifier"] == "x"


def test_merge_oidc_endpoints_normalizes_trailing_slash() -> None:
    settings = Settings()
    merged = oidc.merge_oidc_endpoints(settings, "https://issuer.example/", None)
    assert merged["issuer"] == "https://issuer.example"
    assert merged["issuer_identifier"] == "https://issuer.example"


def test_merge_oidc_endpoints_uses_discovery_and_defaults() -> None:
    settings = Settings()
    discovered = {
        "authorization_endpoint": "https://disc/auth",
        "token_endpoint": "https://disc/token",
        "userinfo_endpoint": "https://disc/user",
        "jwks_uri": "https://disc/jwks",
    }
    merged = oidc.merge_oidc_endpoints(settings, "https://issuer.example/", discovered)
    assert merged["issuer_identifier"] == "https://issuer.example"
    assert merged["authorization_endpoint"] == "https://disc/auth"
    assert merged["token_endpoint"] == "https://disc/token"
    assert merged["userinfo_endpoint"] == "https://disc/user"
    assert merged["jwks_uri"] == "https://disc/jwks"


def test_load_oidc_endpoints_requires_issuer() -> None:
    settings = Settings(oidc_issuer=None)
    with pytest.raises(ValueError, match="OIDC_ISSUER"):
        asyncio.run(oidc.load_oidc_endpoints(settings, _FakeClient(_FakeResponse())))


def test_fetch_discovery_uses_cache() -> None:
    response = _FakeResponse(data={"issuer": "https://issuer.example"})
    client = _FakeClient(response)
    first = asyncio.run(oidc.fetch_discovery("https://issuer.example", client))
    second = asyncio.run(oidc.fetch_discovery("https://issuer.example", client))
    assert first == {"issuer": "https://issuer.example"}
    assert second == {"issuer": "https://issuer.example"}
    assert client.calls == 1


def test_fetch_jwks_raises_for_invalid_payload() -> None:
    client = _FakeClient(_FakeResponse(data={"not_keys": []}))
    with pytest.raises(ValueError, match="JWKS"):
        asyncio.run(oidc.fetch_jwks("https://issuer.example/jwks", client))


def test_verify_id_token_rejects_unsupported_alg() -> None:
    token = jwt.encode({"iss": "iss", "aud": "aud"}, "secret", algorithm="HS256")
    with pytest.raises(ValueError, match="不支持的 id_token 算法"):
        oidc.verify_id_token(token, {"keys": [{}]}, "iss", "aud")


def test_verify_id_token_rejects_empty_jwks_keys() -> None:
    token = "eyJhbGciOiJSUzI1NiJ9.eyJpc3MiOiJpc3MiLCJhdWQiOiJhdWQifQ.sig"
    with pytest.raises(ValueError, match="JWKS keys 为空"):
        oidc.verify_id_token(token, {"keys": []}, "iss", "aud")


def test_fetch_userinfo_handles_non_json_response() -> None:
    client = _FakeClient(_FakeResponse(data=ValueError("bad json")))
    info = asyncio.run(
        oidc.fetch_userinfo("https://issuer.example/userinfo", "t", client)
    )
    assert info == {}
