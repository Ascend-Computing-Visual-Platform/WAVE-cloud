from __future__ import annotations

from hashlib import sha256
from urllib.parse import parse_qs, urlparse
from typing import cast

from fastapi.testclient import TestClient
import pytest

from app.config import Settings, get_settings
from app.services.oauth_flow import OAuthIdentity, OAuthProvider


APP_BINDING_VERIFIER = "a" * 64
APP_BINDING_CHALLENGE = sha256(APP_BINDING_VERIFIER.encode("utf-8")).hexdigest()


def _configure_github(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GITHUB_CLIENT_ID", "github-client")
    monkeypatch.setenv("GITHUB_CLIENT_SECRET", "github-secret")
    monkeypatch.setenv(
        "GITHUB_REDIRECT_URI",
        "http://testserver/api/auth/oauth/github/callback",
    )
    monkeypatch.setenv("OAUTH_WEB_CALLBACK_URI", "http://web.example/auth/callback")
    monkeypatch.setenv("OAUTH_APP_CALLBACK_URI", "waveapp://oauth/callback")
    get_settings.cache_clear()


async def _github_identity(*_args, **_kwargs) -> OAuthIdentity:
    return OAuthIdentity(
        provider="github",
        provider_user_id="github-42",
        display_name="Octo User",
        email="octo@example.com",
        avatar_url="https://avatars.example/octo.png",
    )


def _start_github(client: TestClient, client_type: str = "web") -> tuple[str, str]:
    params = {"client": client_type}
    if client_type == "app":
        params["binding_challenge"] = APP_BINDING_CHALLENGE
    response = client.get("/api/auth/github/authorize", params=params)
    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    data = body["data"]
    state = parse_qs(urlparse(data["url"]).query)["state"][0]
    return data["flow_nonce"], state


def test_test_account_login_is_explicitly_gated(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    disabled = client.post("/api/auth/test-login")
    assert disabled.json() == {"ok": False, "error": "测试账号入口未启用"}

    monkeypatch.setenv("AUTH_TEST_LOGIN_ENABLED", "true")
    monkeypatch.setenv("AUTH_TEST_USERNAME", "mobile_test")
    get_settings.cache_clear()
    enabled = client.post("/api/auth/test-login")
    body = enabled.json()
    assert body["ok"] is True
    assert body["data"]["user"]["username"] == "mobile_test"
    assert body["data"]["test_account"] is True
    me = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {body['data']['access_token']}"},
    )
    assert me.json()["data"]["username"] == "mobile_test"


def test_provider_availability_does_not_expose_credentials(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    _configure_github(monkeypatch)
    body = client.get("/api/auth/providers").json()
    assert body["data"]["github"] is True
    assert "client_id" not in str(body).lower()
    assert "secret" not in str(body).lower()


def test_login_callbacks_and_test_account_have_production_guards() -> None:
    with pytest.raises(ValueError, match="waveapp://oauth/callback"):
        Settings(oauth_app_callback_uri="waveapp://other/callback")

    with pytest.raises(ValueError, match="禁止启用"):
        Settings(
            wave_production=True,
            auth_test_login_enabled=True,
            huawei_iam_demo=False,
            JWT_SECRET="x" * 64,
            database_url="postgresql+psycopg://wave:password@db/wave",
            cors_origins=["https://wave.example.com"],
            oauth_web_callback_uri="https://web.example/auth/callback",
            github_client_id=None,
            github_client_secret=None,
            github_redirect_uri=None,
            wechat_app_id=None,
            wechat_app_secret=None,
            wechat_redirect_uri=None,
            huawei_consumer_client_id=None,
            huawei_consumer_client_secret=None,
            huawei_consumer_redirect_uri=None,
        )

    with pytest.raises(ValueError, match="必须使用 HTTPS"):
        Settings(
            wave_production=True,
            huawei_iam_demo=False,
            JWT_SECRET="x" * 64,
            database_url="postgresql+psycopg://wave:password@db/wave",
            cors_origins=["https://wave.example.com"],
            oauth_web_callback_uri="http://web.example/auth/callback",
            github_client_id=None,
            github_client_secret=None,
            github_redirect_uri=None,
            wechat_app_id=None,
            wechat_app_secret=None,
            wechat_redirect_uri=None,
            huawei_consumer_client_id=None,
            huawei_consumer_client_secret=None,
            huawei_consumer_redirect_uri=None,
        )


@pytest.mark.parametrize(
    ("overrides", "message"),
    [
        ({"JWT_SECRET": "short"}, "JWT_SECRET"),
        ({"database_url": "sqlite:///data/app.db"}, "DATABASE_URL"),
        ({"cors_origins": ["*"]}, "CORS_ORIGINS"),
        ({"cors_origins": ["http://wave.example.com"]}, "HTTPS"),
        (
            {
                "github_client_id": "client-id",
                "github_client_secret": None,
                "github_redirect_uri": "https://wave.example.com/api/v1/auth/oauth/github/callback",
            },
            "GitHub OAuth 配置必须完整",
        ),
        (
            {
                "wechat_mobile_app_id": "mobile-app-id",
                "wechat_mobile_app_secret": None,
            },
            "WeChat Mobile OAuth 配置必须完整",
        ),
    ],
)
def test_production_rejects_unsafe_runtime_config(
    overrides: dict[str, object], message: str
) -> None:
    values: dict[str, object] = {
        "wave_production": True,
        "huawei_iam_demo": False,
        "auth_test_login_enabled": False,
        "JWT_SECRET": "x" * 64,
        "database_url": "postgresql+psycopg://wave:password@db/wave",
        "cors_origins": ["https://wave.example.com"],
        "oauth_web_callback_uri": "https://wave.example.com/auth/callback",
        "github_client_id": None,
        "github_client_secret": None,
        "github_redirect_uri": None,
        "wechat_app_id": None,
        "wechat_app_secret": None,
        "wechat_redirect_uri": None,
        "huawei_consumer_client_id": None,
        "huawei_consumer_client_secret": None,
        "huawei_consumer_redirect_uri": None,
        "wechat_mobile_app_id": None,
        "wechat_mobile_app_secret": None,
    }
    values.update(overrides)
    with pytest.raises(ValueError, match=message):
        Settings(**values)


def test_production_accepts_complete_github_and_huawei_cloud_config() -> None:
    settings = Settings(
        wave_production=True,
        huawei_iam_demo=False,
        auth_test_login_enabled=False,
        JWT_SECRET="x" * 64,
        database_url="postgresql+psycopg://wave:password@rds.internal/wave",
        cors_origins=["https://wave.example.com"],
        oauth_web_callback_uri="https://wave.example.com/auth/callback",
        github_client_id="github-client-id",
        github_client_secret="github-client-secret",
        github_redirect_uri=(
            "https://wave.example.com/api/v1/auth/oauth/github/callback"
        ),
        wechat_app_id=None,
        wechat_app_secret=None,
        wechat_redirect_uri=None,
        wechat_mobile_app_id=None,
        wechat_mobile_app_secret=None,
        huawei_consumer_client_id=None,
        huawei_consumer_client_secret=None,
        huawei_consumer_redirect_uri=None,
    )
    assert settings.wave_production is True


def test_web_oauth_state_callback_and_one_time_grant(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _configure_github(monkeypatch)
    monkeypatch.setattr("app.routers.auth.exchange_provider_identity", _github_identity)
    flow_nonce, state = _start_github(client)

    callback = client.get(
        "/api/auth/oauth/github/callback",
        params={"code": "provider-code", "state": state},
        follow_redirects=False,
    )
    assert callback.status_code == 302
    location = callback.headers["location"]
    params = parse_qs(urlparse(location).query)
    assert location.startswith("http://web.example/auth/callback?")
    assert params["flow"] == [flow_nonce]
    assert params["provider"] == ["github"]
    grant = params["grant"][0]

    exchange = client.post(
        "/api/auth/oauth/grant",
        json={"grant": grant, "flow_nonce": flow_nonce, "client": "web"},
    )
    body = exchange.json()
    assert body["ok"] is True
    assert body["data"]["user"]["username"] == "Octo User"
    assert body["data"]["access_token"]

    replay = client.post(
        "/api/auth/oauth/grant",
        json={"grant": grant, "flow_nonce": flow_nonce, "client": "web"},
    )
    assert replay.json()["ok"] is False


def test_app_oauth_returns_only_one_time_grant_in_deep_link(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _configure_github(monkeypatch)
    monkeypatch.setattr("app.routers.auth.exchange_provider_identity", _github_identity)
    flow_nonce, state = _start_github(client, "app")
    callback = client.get(
        "/api/auth/oauth/github/callback",
        params={"code": "provider-code", "state": state},
        follow_redirects=False,
    )
    location = callback.headers["location"]
    params = parse_qs(urlparse(location).query)
    assert location.startswith("waveapp://oauth/callback?")
    assert params["flow"] == [flow_nonce]
    assert "access_token" not in location
    assert "grant" in params
    assert APP_BINDING_VERIFIER not in location

    grant = params["grant"][0]
    missing_binding = client.post(
        "/api/auth/oauth/grant",
        json={"grant": grant, "flow_nonce": flow_nonce, "client": "app"},
    ).json()
    assert missing_binding["ok"] is False

    intercepted = client.post(
        "/api/auth/oauth/grant",
        json={
            "grant": grant,
            "flow_nonce": flow_nonce,
            "client": "app",
            "binding_verifier": "b" * 64,
        },
    ).json()
    assert intercepted["ok"] is False

    legitimate_app = client.post(
        "/api/auth/oauth/grant",
        json={
            "grant": grant,
            "flow_nonce": flow_nonce,
            "client": "app",
            "binding_verifier": APP_BINDING_VERIFIER,
        },
    ).json()
    assert legitimate_app["ok"] is True
    assert legitimate_app["data"]["access_token"]


def test_app_oauth_requires_a_valid_client_binding_challenge(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _configure_github(monkeypatch)
    missing = client.get("/api/auth/github/authorize", params={"client": "app"}).json()
    invalid = client.get(
        "/api/auth/github/authorize",
        params={"client": "app", "binding_challenge": "not-a-sha256"},
    ).json()
    assert missing == {
        "ok": False,
        "error": "App OAuth 客户端绑定 challenge 无效",
    }
    assert invalid == missing


def test_oauth_grant_before_provider_callback_is_rejected_cleanly(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _configure_github(monkeypatch)
    flow_nonce, _ = _start_github(client)

    response = client.post(
        "/api/auth/oauth/grant",
        json={"grant": "not-authorized", "flow_nonce": flow_nonce, "client": "web"},
    )

    assert response.status_code == 200
    assert response.json() == {
        "ok": False,
        "error": "OAuth 登录票据无效、过期或已经使用",
    }


def test_oauth_callback_rejects_invalid_and_reused_state(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _configure_github(monkeypatch)
    monkeypatch.setattr("app.routers.auth.exchange_provider_identity", _github_identity)
    invalid = client.get(
        "/api/auth/oauth/github/callback",
        params={"code": "c", "state": "invalid"},
        follow_redirects=False,
    )
    assert invalid.status_code == 400

    _, state = _start_github(client)
    first = client.get(
        "/api/auth/oauth/github/callback",
        params={"code": "c", "state": state},
        follow_redirects=False,
    )
    assert first.status_code == 302
    reused = client.get(
        "/api/auth/oauth/github/callback",
        params={"code": "c", "state": state},
        follow_redirects=False,
    )
    assert reused.status_code == 409


@pytest.mark.parametrize(
    ("provider", "authorize_path", "callback_path", "environment"),
    [
        (
            "wechat",
            "/api/auth/wechat/authorize",
            "/api/auth/oauth/wechat/callback",
            {
                "WECHAT_APP_ID": "wx-id",
                "WECHAT_APP_SECRET": "wx-secret",
                "WECHAT_REDIRECT_URI": (
                    "http://testserver/api/auth/oauth/wechat/callback"
                ),
            },
        ),
        (
            "huawei-consumer",
            "/api/auth/huawei-consumer/authorize",
            "/api/auth/oauth/huawei-consumer/callback",
            {
                "HUAWEI_CONSUMER_CLIENT_ID": "hw-id",
                "HUAWEI_CONSUMER_CLIENT_SECRET": "hw-secret",
                "HUAWEI_CONSUMER_REDIRECT_URI": (
                    "http://testserver/api/auth/oauth/huawei-consumer/callback"
                ),
            },
        ),
    ],
)
def test_wechat_and_huawei_use_same_verified_one_time_grant_flow(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    provider: str,
    authorize_path: str,
    callback_path: str,
    environment: dict[str, str],
) -> None:
    for name, value in environment.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setenv("OAUTH_WEB_CALLBACK_URI", "http://web.example/auth/callback")
    get_settings.cache_clear()

    async def identity(*_args, **_kwargs) -> OAuthIdentity:
        return OAuthIdentity(
            provider=cast(OAuthProvider, provider),
            provider_user_id=f"{provider}-user-1",
            display_name=f"{provider} user",
            email=None,
            avatar_url=None,
        )

    monkeypatch.setattr("app.routers.auth.exchange_provider_identity", identity)
    start = client.get(authorize_path, params={"client": "web"}).json()
    assert start["ok"] is True
    data = start["data"]
    state = parse_qs(urlparse(data["url"]).query)["state"][0]
    callback = client.get(
        callback_path,
        params={"code": "provider-code", "state": state},
        follow_redirects=False,
    )
    params = parse_qs(urlparse(callback.headers["location"]).query)
    exchange = client.post(
        "/api/auth/oauth/grant",
        json={
            "grant": params["grant"][0],
            "flow_nonce": data["flow_nonce"],
            "client": "web",
        },
    ).json()
    assert exchange["ok"] is True
    assert exchange["data"]["provider"] == provider


def test_wechat_native_harmony_flow_exchanges_code_on_backend(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("WECHAT_MOBILE_APP_ID", "wx-mobile-id")
    monkeypatch.setenv("WECHAT_MOBILE_APP_SECRET", "wx-mobile-secret")
    get_settings.cache_clear()

    async def identity(*_args, **_kwargs) -> OAuthIdentity:
        return OAuthIdentity(
            provider="wechat",
            provider_user_id="wechat-native-unionid",
            display_name="Harmony 微信用户",
            email=None,
            avatar_url="https://wx.example/avatar.png",
        )

    monkeypatch.setattr("app.routers.auth.exchange_wechat_identity", identity)
    providers = client.get("/api/auth/providers").json()
    assert providers["data"]["wechat_native"] is True
    assert "wx-mobile-id" not in str(providers)
    assert "wx-mobile-secret" not in str(providers)

    start = client.get("/api/auth/wechat/native/authorize").json()
    assert start["ok"] is True
    assert start["data"]["mode"] == "native"
    assert start["data"]["app_id"] == "wx-mobile-id"
    callback_body = {
        "flow_nonce": start["data"]["flow_nonce"],
        "state": start["data"]["state"],
        "code": "wechat-opensdk-code",
    }
    callback = client.post(
        "/api/auth/wechat/native/callback", json=callback_body
    ).json()
    assert callback["ok"] is True
    assert callback["data"]["provider"] == "wechat"
    assert callback["data"]["user"]["username"] == "Harmony 微信用户"
    token = callback["data"]["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert me["ok"] is True
    assert me["data"]["username"] == "Harmony 微信用户"

    replay = client.post("/api/auth/wechat/native/callback", json=callback_body).json()
    assert replay["ok"] is False
    assert "已经使用" in replay["error"]


def test_wechat_native_harmony_flow_rejects_mismatched_state(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("WECHAT_MOBILE_APP_ID", "wx-mobile-id")
    monkeypatch.setenv("WECHAT_MOBILE_APP_SECRET", "wx-mobile-secret")
    get_settings.cache_clear()
    start = client.get("/api/auth/wechat/native/authorize").json()["data"]

    callback = client.post(
        "/api/auth/wechat/native/callback",
        json={
            "flow_nonce": start["flow_nonce"],
            "state": "wrong-state",
            "code": "wechat-opensdk-code",
        },
    ).json()

    assert callback == {
        "ok": False,
        "error": "微信原生登录 state 无效、过期或已经使用",
    }
